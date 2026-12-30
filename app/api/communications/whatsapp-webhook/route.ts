// Only Meta's signed status callbacks are accepted. No outgoing send or
// inbound chat storage occurs here, including on callback retries.
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function secretEqual(left: string, right: string) {
  const a=Buffer.from(left), b=Buffer.from(right);
  return a.length===b.length && timingSafeEqual(a,b);
}

export async function GET(request: Request) {
  const token=process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim();
  if (!token || token.length<32) return new Response("Unavailable",{status:503});
  const query=new URL(request.url).searchParams;
  const challenge=query.get("hub.challenge");
  if (query.get("hub.mode")!=="subscribe" || !challenge || !/^\d{1,200}$/.test(challenge) ||
      !secretEqual(query.get("hub.verify_token")||"",token)) return new Response("Forbidden",{status:403});
  return new Response(challenge,{status:200,headers:{"Content-Type":"text/plain","Cache-Control":"no-store"}});
}

export async function POST(request: Request) {
  const secret=process.env.WHATSAPP_APP_SECRET?.trim();
  const account=process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
  const phone=process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!secret || !account || !phone || !/^\d+$/.test(account) || !/^\d+$/.test(phone)) return new Response("Unavailable",{status:503});
  const signature=request.headers.get("x-hub-signature-256")||"";
  if (!/^sha256=[a-f0-9]{64}$/i.test(signature)) return new Response("Forbidden",{status:403});
  if (Number(request.headers.get("content-length")||0)>1024*1024) return new Response("Payload too large",{status:413});
  const raw=Buffer.from(await request.arrayBuffer());
  if (raw.length>1024*1024) return new Response("Payload too large",{status:413});
  const expected=createHmac("sha256",secret).update(raw).digest("hex");
  if (!secretEqual(signature.toLowerCase(),"sha256="+expected)) return new Response("Forbidden",{status:403});
  let payload;
  try { payload=JSON.parse(raw.toString("utf8")); } catch { return new Response("Bad request",{status:400}); }
  if (payload?.object!=="whatsapp_business_account" || !Array.isArray(payload.entry)) return new Response("OK");
  // No raw content, names, contacts, BSUIDs or error text are persisted.
  for (const entry of payload.entry) {
    if (entry?.id!==account || !Array.isArray(entry.changes)) continue;
    for (const change of entry.changes) {
      const value=change?.value;
      if (change?.field!=="messages" || value?.messaging_product!=="whatsapp" || value?.metadata?.phone_number_id!==phone || !Array.isArray(value.statuses)) continue;
      for (const event of value.statuses) {
        if (!event || event.recipient_type==="group" || !["sent","delivered","read","failed"].includes(event.status) ||
            typeof event.id!=="string" || !/^wamid\.[A-Za-z0-9_+.=/~-]{1,500}$/.test(event.id) ||
            typeof event.timestamp!=="string" || !/^\d{1,10}$/.test(event.timestamp)) continue;
        const epoch=Number(event.timestamp);
        if (epoch<946684800 || epoch>4102444800) continue;
        const recipient=typeof event.recipient_id==="string"&&/^[1-9]\d{7,14}$/.test(event.recipient_id)?event.recipient_id:null;
        if (event.recipient_id!=null && !recipient) continue;
        const hint=typeof event.biz_opaque_callback_data==="string"?/^purespace-delivery:([1-9]\d{0,14})$/.exec(event.biz_opaque_callback_data):null;
        const error=Array.isArray(event.errors)?event.errors.find((e: {code?:unknown}|null)=>Number.isSafeInteger(e?.code)&&Number(e?.code)>0&&Number(e?.code)<=2147483647):null;
        const errorCode=event.status==="failed"&&error?Number(error.code):null;
        const {error:dbError}=await db.rpc("record_whatsapp_delivery_status",{
          p_message_id:event.id,p_delivery_hint:hint?Number(hint[1]):null,p_recipient:recipient,
          p_status:event.status,p_epoch:epoch,p_error_code:errorCode,
        });
        if(dbError) {
          console.error("WhatsApp status could not be recorded");
          return new Response("Retry later",{status:500});
        }
      }
    }
  }
  return new Response("OK",{status:200});
}
