-- Additive, status-only migration. Existing attempts remain reserved.
BEGIN;
ALTER TABLE public.communication_deliveries
  ADD COLUMN IF NOT EXISTS wa_status text CHECK (wa_status IN ('sent','delivered','read','failed')),
  ADD COLUMN IF NOT EXISTS wa_status_at timestamptz,
  ADD COLUMN IF NOT EXISTS wa_error_code integer,
  ADD COLUMN IF NOT EXISTS wa_event_id text;

CREATE INDEX IF NOT EXISTS communication_deliveries_wa_provider_idx
  ON public.communication_deliveries(provider_id) WHERE channel='whatsapp';

-- Only the service role can invoke this atomic update. It intentionally
-- never changes the original send attempt, enables retries, or creates rows.
-- A callback arriving before the POST response may use the reservation hint
-- only if the destination matches and the original provider ID is unknown.
CREATE OR REPLACE FUNCTION public.record_whatsapp_delivery_status(
  p_message_id text, p_delivery_hint bigint, p_recipient text,
  p_status text, p_epoch bigint, p_error_code integer
) RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  event_at timestamptz;
  affected bigint;
  incoming_rank integer;
BEGIN
  IF p_message_id IS NULL OR p_message_id !~ '^wamid\.[A-Za-z0-9_+.=/~-]{1,500}$'
    OR p_status IS NULL OR p_status NOT IN ('sent','failed','delivered','read')
    OR p_epoch IS NULL OR p_epoch NOT BETWEEN 946684800 AND 4102444800
    OR (p_recipient IS NOT NULL AND p_recipient !~ '^[1-9][0-9]{7,14}$')
  THEN RETURN false; END IF;
  event_at := pg_catalog.to_timestamp(p_epoch::double precision);
  incoming_rank := CASE p_status WHEN 'sent' THEN 1 WHEN 'failed' THEN 2 WHEN 'delivered' THEN 3 WHEN 'read' THEN 4 END;
  UPDATE public.communication_deliveries AS d
    SET wa_status = p_status, wa_status_at = event_at,
        wa_error_code = CASE WHEN p_status='failed' THEN p_error_code ELSE NULL END,
        wa_event_id = p_message_id
    WHERE d.channel='whatsapp'
      AND (p_recipient IS NULL OR d.recipient_address='+'||p_recipient)
      AND (d.provider_id=p_message_id OR
        (d.provider_id IS NULL AND d.id=p_delivery_hint AND p_recipient IS NOT NULL
         AND d.recipient_address='+'||p_recipient AND d.status IN ('sending','uncertain')))
      AND (d.wa_event_id IS NULL OR d.wa_event_id=p_message_id)
      AND (
        d.wa_status IS NULL OR
        incoming_rank > (CASE d.wa_status WHEN 'sent' THEN 1 WHEN 'failed' THEN 2 WHEN 'delivered' THEN 3 WHEN 'read' THEN 4 END)
        OR (d.wa_status=p_status AND (d.wa_status_at IS NULL OR event_at>d.wa_status_at))
      );
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected>0;
END;
$$;
REVOKE ALL ON FUNCTION public.record_whatsapp_delivery_status(text,bigint,text,text,bigint,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_whatsapp_delivery_status(text,bigint,text,text,bigint,integer) TO service_role;
COMMIT;
