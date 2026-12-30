import { NextResponse } from "next/server";
import { requireOfficeSession } from "@/lib/auth/authorization";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { communicationOverview, sendCommunication, communicationConfig, sendGmailTest, checkWhatsAppHealth } from "@/lib/communications";
import { isDate, positiveId, torontoDate, phoneNumber } from "@/lib/communication-format";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function fail(error: string,status=400) {return NextResponse.json({success:false,error},{status});}
export async function POST(request: Request) {
  try {
    if (!await requireOfficeSession()) return fail("Unauthorized",401);
    const body = await request.json();
    if(body.action==="check-whatsapp-health") return NextResponse.json({success:true,data:await checkWhatsAppHealth()});
    if (body.action==="test-email") {
      const origin=request.headers.get("origin");
      if (request.headers.get("sec-fetch-site")==="cross-site" || (origin && origin!==new URL(request.url).origin) ||
          !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail("Forbidden test request.",403);
      if (body.confirmed!==true || typeof body.recipientAddress!=="string") return fail("Confirm the configured business Gmail first.");
      const result=await sendGmailTest(body.recipientAddress,true,body.retryFailed===true);
      return NextResponse.json({success:true,data:result});
    }
    const date = body.date ?? torontoDate(new Date(),1);
    if (!isDate(date)) return fail("Invalid date.");
    if (body.action==="overview") return NextResponse.json({success:true,data:await communicationOverview(date)});
    const channel = body.channel;
    if(body.action==="automatic"){
      if((channel!=="whatsapp"&&channel!=="email")||typeof body.enabled!=="boolean")return fail("Invalid setting.");
      const config=communicationConfig();
      if(body.enabled&&!(channel==="whatsapp"?config.autoWhatsAppAllowed:config.autoEmailAllowed))return fail("Configure the provider and allow automatic sending on the server first.");
      const {error}=await db.from("communication_settings").upsert({channel,auto_enabled:body.enabled,updated_at:new Date().toISOString()},{onConflict:"channel"});
      if(error)throw error;
      return NextResponse.json({success:true});
    }
    const id = positiveId(body.recipientId);
    if ((channel!=="whatsapp" && channel!=="email") || !id) return fail("Invalid recipient.");
    if (body.action==="preference") {
      if (typeof body.enabled!=="boolean") return fail("Invalid preference.");
      let address="";
      if(channel==="whatsapp"){
        const {data,error}=await db.from("employees").select("phone,status").eq("id",id).maybeSingle();
        if(error)throw error;
        if(!data||data.status==="Inactive")return fail("Cleaner not found.",404);
        address=phoneNumber(data.phone||"");
      }else{
        const {data,error}=await db.from("owners").select("email").eq("id",id).maybeSingle();
        if(error)throw error;
        if(!data)return fail("Owner not found.",404);
        address=String(data.email||"").trim().toLowerCase();
      }
      const approvedAddress=channel==="whatsapp"?phoneNumber(String(body.recipientAddress||"")):String(body.recipientAddress||"").trim().toLowerCase();
      if(body.enabled && (!address || address!==approvedAddress || (channel==="email"&&!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(address))))return fail("Contact changed or is invalid. Refresh and verify permission.",409);
      const {error} = await db.from("communication_preferences").upsert({channel,recipient_id:id,recipient_address:address,enabled:body.enabled,updated_at:new Date().toISOString()},{onConflict:"channel,recipient_id"});
      if (error) throw error;
      return NextResponse.json({success:true});
    }
    if (body.action==="send") {
      if (date < torontoDate()) return fail("Cannot send reminders for a past date.");
      const overview = await communicationOverview(date);
      const draft = overview.drafts.find(d=>d.channel===channel && d.recipientId===id);
      if (!draft || draft.fingerprint!==body.fingerprint) return fail("Schedule changed. Refresh and review the current message first.",409);
      const result = await sendCommunication(draft);
      return NextResponse.json({success:true,data:result});
    }
    // Only explicitly rejected attempts may be reset after office verifies non-delivery.
    if (body.action==="reset-failed" && body.confirmed===true) {
      let reset = db.from("communication_deliveries").delete().eq("channel",channel).eq("recipient_id",id).eq("cleaning_date",date).eq("status","failed");
      // A signed callback represents a real provider attempt, even if an
      // asynchronous status raced with the original HTTP response.
      if(channel==="whatsapp") reset=reset.is("wa_event_id",null);
      const {error}=await reset;
      if (error) throw error;
      return NextResponse.json({success:true});
    }
    return fail("Invalid action.");
  } catch (error) {
    console.error("Communications request failed",error);
    return fail("Unable to process communications. Check migration and server logs.",500);
  }
}
