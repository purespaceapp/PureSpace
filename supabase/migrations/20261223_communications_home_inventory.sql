-- Additive migration. Does not touch invoices, accounting, schedule, or supplies.
BEGIN;

CREATE TABLE IF NOT EXISTS public.communication_settings (
  channel text PRIMARY KEY CHECK (channel IN ('whatsapp','email')),
  auto_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.communication_settings(channel) VALUES ('whatsapp'),('email') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.communication_preferences (
  channel text NOT NULL CHECK (channel IN ('whatsapp','email')),
  recipient_id bigint NOT NULL CHECK (recipient_id > 0),
  enabled boolean NOT NULL DEFAULT false,
  recipient_address text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (channel, recipient_id)
);

CREATE TABLE IF NOT EXISTS public.communication_deliveries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  channel text NOT NULL CHECK (channel IN ('whatsapp','email')),
  recipient_id bigint NOT NULL,
  cleaning_date date NOT NULL,
  recipient_address text NOT NULL,
  schedule_ids bigint[] NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending','accepted','failed','uncertain')),
  provider_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(channel, recipient_id, cleaning_date)
);

CREATE TABLE IF NOT EXISTS public.home_inventory_inspections (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  property_id bigint REFERENCES public.properties(id) ON DELETE SET NULL,
  property_name text NOT NULL,
  employee_id bigint REFERENCES public.employees(id) ON DELETE SET NULL,
  employee_name text NOT NULL,
  -- Keep the report even if a schedule is later deleted.
  schedule_id bigint REFERENCES public.schedule(id) ON DELETE SET NULL,
  inspection_date date NOT NULL,
  items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) BETWEEN 1 AND 100),
  notes text NOT NULL DEFAULT '',
  photo_path text,
  submission_id uuid NOT NULL UNIQUE,
  payload_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS home_inventory_property_date_idx
  ON public.home_inventory_inspections(property_id, created_at DESC);
CREATE INDEX IF NOT EXISTS home_inventory_employee_date_idx
  ON public.home_inventory_inspections(employee_id, created_at DESC);

ALTER TABLE public.communication_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.home_inventory_inspections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.communication_settings, public.communication_preferences, public.communication_deliveries,
  public.home_inventory_inspections FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.communication_settings, public.communication_preferences,
  public.communication_deliveries, public.home_inventory_inspections TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.communication_deliveries_id_seq,
  public.home_inventory_inspections_id_seq TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('home-inventory-private','home-inventory-private',false,2097152,
  ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO NOTHING;
COMMIT;
