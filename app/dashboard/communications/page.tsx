"use client";
import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Mail, MessageCircle, RefreshCw, Copy, Send, Settings } from "lucide-react";
import { torontoDate, type Channel, type Contact, type MessageDraft } from "@/lib/communication-format";

type Delivery = { channel:Channel; recipient_id:number; status:string; error:string|null; updated_at:string; message:string; provider_id:string|null;wa_status?: "sent"|"delivered"|"read"|"failed"|null;wa_status_at?:string|null;wa_error_code?:number|null;wa_event_id?:string|null };
type Draft = MessageDraft & {fingerprint:string;delivery:Delivery|null;changedAfterSend:boolean};
type GmailTest = {address:string;date:string;status:"not_sent"|"sending"|"accepted"|"failed"|"uncertain"|"unavailable";error:string|null;updatedAt:string|null;retryAllowed:boolean};
type Overview = { date:string; gmailTest:GmailTest|null; config:{whatsappReady:boolean;emailReady:boolean;emailProvider:"gmail"|"resend"|"unconfigured";whatsappApprovedCounts:number[];whatsappConfigChecks:Record<string,boolean>;whatsappWebhookConfigured:boolean;autoWhatsApp:boolean;autoEmail:boolean;autoWhatsAppAllowed:boolean;autoEmailAllowed:boolean};contacts:Record<Channel,Contact[]>;drafts:Draft[];unmatchedCleaners:number[];unmatchedOwners:number[];deliveries:Delivery[] };

type MetaHealth = {ok:boolean;reason?:string;senderSuffix?:string;status?:string;entities?:{type:string;status:string;codes:number[]}[]};
function deliveryLabel(d:Delivery|null) {
  if(!d)return "Not sent";
  if(d.channel==="whatsapp"){
    if(d.wa_status==="read")return "Read by recipient";
    if(d.wa_status==="delivered")return "Delivered";
    if(d.wa_status==="sent")return "Sent by Meta — awaiting delivery";
    if(d.wa_status==="failed")return "Delivery failed";
    if(d.status==="accepted")return "Accepted — delivery unconfirmed";
  }
  return d.status==="accepted"?"Accepted by provider":d.status;
}
function deliveryColor(d:Delivery|null) {
  if(d?.wa_status==="failed"||d?.status==="failed")return "bg-red-100 text-red-800";
  if(d?.wa_status==="delivered"||d?.wa_status==="read"||(d?.channel==="email"&&d?.status==="accepted"))return "bg-green-100 text-green-800";
  if(d?.channel==="whatsapp"&&(d.status==="accepted"||d.wa_status==="sent"))return "bg-amber-100 text-amber-800";
  return "bg-slate-100 text-slate-600";
}
function whatsappFailure(code:number|null|undefined) {
  if(code===131042)return "Meta reported a payment or billing eligibility issue. Review billing before any follow-up.";
  if(code===131026)return "Meta could not deliver to this recipient. Verify their WhatsApp number and account.";
  if(code===131031)return "Meta reported an account restriction. Review WhatsApp Manager.";
  return "Meta reported unsuccessful delivery. Review the error code before following up.";
}
async function api(payload:Record<string,unknown>) {
  const response=await fetch("/api/communications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),cache:"no-store"});
  const body=await response.json();
  if (!response.ok || !body.success) throw new Error(body.error || "Unable to load communications.");
  return body.data;
}
const button="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40";
// Render the exact message, including the fixed WhatsApp paragraph breaks
// and bold headings, without exposing formatting markers in the preview.
function MessagePreview({message,channel}:{message:string;channel:Channel}) {
  return <div className={`mt-4 flex-1 break-words rounded-2xl border p-4 text-sm leading-relaxed text-slate-700 sm:p-5 ${channel==="whatsapp"?"border-emerald-100 bg-[#F2FAF6]":"border-slate-200 bg-[#F8FAFC]"}`}>
    {message.split("\n").map((line,index)=>{
      if (!line) return <div key={index} className="h-3" aria-hidden="true"/>;
      const heading = /^\*(.+)\*$/.exec(line);
      const field = /^(Service type:|From:|Until:|Guest checkout:|Guest check-in:|Service start:|Service end:|Additional notes:)(.*)$/.exec(line);
      const numbered = /^\d+\.\s/.test(line);
      if (heading || numbered) return <p key={index} className={`font-bold ${line.includes("DAILY SCHEDULE")?"text-base text-[#176B50]":"text-[#1F4E79]"}`}>{heading?.[1]??line}</p>;
      if (field) return <p key={index}><span className="font-semibold text-slate-600">{field[1]}</span>{field[2]}</p>;
      return <p key={index} className="whitespace-pre-wrap">{line}</p>;
    })}
  </div>;
}
export default function CommunicationsPage() {
  const [date,setDate]=useState(()=>torontoDate(new Date(),1));
  const [channel,setChannel]=useState<Channel>("whatsapp");
  const [data,setData]=useState<Overview|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [showSettings,setShowSettings]=useState(false);
  const [health,setHealth]=useState<MetaHealth|null>(null);
  async function checkHealth() {
    setBusy(true);setHealth(null);setError("");
    try { setHealth(await api({action:"check-whatsapp-health"})); }
    catch(e){setError(e instanceof Error?e.message:"Could not check Meta.");}
    finally{setBusy(false);}
  }
  const refresh=useCallback(async()=>{
    setBusy(true);setError("");
    try {setData(await api({action:"overview",date}));}
    catch(e){setData(null);setError(e instanceof Error?e.message:"Unable to load.");}
    finally{setBusy(false);}
  },[date]);
  useEffect(()=>{void refresh();},[refresh]);

  async function perform(action:Record<string,unknown>) {
    setBusy(true);setError("");setNotice("");
    try {
      const result=await api({...action,date});
      setNotice(result?.status ? `${result.status}: ${result.reason || "Provider accepted the message."}` : "Settings updated.");
      setData(await api({action:"overview",date}));
    } catch(e){setError(e instanceof Error?e.message:"Operation failed.");}
    finally{setBusy(false);}
  }
  const current=data?.date===date ? data : null;
  const drafts=current?.drafts.filter(d=>d.channel===channel)??[];
  const ready=channel==="whatsapp"?current?.config.whatsappReady:current?.config.emailReady;
  const automatic=channel==="whatsapp"?current?.config.autoWhatsApp:current?.config.autoEmail;
  const autoAllowed=channel==="whatsapp"?current?.config.autoWhatsAppAllowed:current?.config.autoEmailAllowed;
  const isGmail=channel==="email"&&current?.config.emailProvider==="gmail";
  const gmailTest=current?.gmailTest;
  const missing=channel==="whatsapp"?current?.unmatchedCleaners:current?.unmatchedOwners;
  return <main className="mx-auto max-w-6xl space-y-6 p-5 sm:p-8">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-3xl font-black text-[#1F4E79]">Communications</h1><p className="mt-2 text-sm text-slate-500">Send reminders from your manually scheduled cleanings.</p></div>
      <button className={button} disabled={busy} onClick={()=>void refresh()}><RefreshCw className="mr-2 inline h-4 w-4"/> Refresh</button>
    </header>
    <div className="flex flex-wrap gap-2">
      {(["whatsapp","email"] as const).map(c=><button key={c} onClick={()=>{setChannel(c);setNotice("");}} className={`rounded-xl px-5 py-3 text-sm font-bold ${channel===c?"bg-[#1F4E79] text-white":"border border-slate-200 bg-white text-slate-600"}`}>{c==="whatsapp"?<MessageCircle className="mr-2 inline h-4 w-4"/>:<Mail className="mr-2 inline h-4 w-4"/>}{c==="whatsapp"?"Cleaner WhatsApp":"Owner emails"}</button>)}
    </div>
    <section className="rounded-3xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <label className="text-sm font-semibold text-slate-700"><CalendarDays className="mr-2 inline h-4 w-4"/>Cleaning date (Toronto)
          <input className="mt-2 block rounded-xl border border-slate-200 p-3" type="date" value={date} disabled={busy} onChange={e=>{if(e.target.value)setDate(e.target.value);}}/>
        </label>
        <button className={button} onClick={()=>setShowSettings(v=>!v)}><Settings className="mr-2 inline h-4 w-4"/> Recipient permissions</button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className={`rounded-full px-3 py-1 font-semibold ${ready?"bg-green-100 text-green-800":"bg-amber-100 text-amber-800"}`}>{isGmail?(ready?"Gmail configured":"Gmail not configured"):(ready?"Provider configured":"Provider not configured")}</span>
        <span className={`rounded-full px-3 py-1 font-semibold ${automatic?"bg-green-100 text-green-800":"bg-slate-100 text-slate-700"}`}>Automatic sending: {automatic?"On":"Off"}</span>
      </div>
      {current&&!ready&&<p className="mt-3 text-sm text-slate-600">{channel==="whatsapp"?"Connect WhatsApp Business and approve your English schedule templates to unlock direct and automatic sending.":"Connect your email provider to unlock direct and automatic sending."} You can preview and copy messages now.</p>}
      {ready&&isGmail&&gmailTest&&<div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-bold text-[#1F4E79]">Test Gmail connection</h2>
            <p className="mt-1 break-words text-sm text-slate-600">Send only to <strong>{gmailTest.address}</strong>. No customer emails or cleanings will be created.</p>
          </div>
          <button className="rounded-xl bg-[#2E7BBE] px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
            disabled={busy||!(gmailTest.status==="not_sent"||gmailTest.retryAllowed)}
            onClick={()=>{
              const retry=gmailTest.status==="failed";
              if(confirm(retry?`Confirm you checked Gmail Sent mail and the previous test was not accepted. Retry only to ${gmailTest.address}?`:`Send one internal test email only to ${gmailTest.address}?`)){
                void perform({action:"test-email",recipientAddress:gmailTest.address,confirmed:true,retryFailed:retry});
              }
            }}><Send className="mr-1 inline h-4 w-4"/>{gmailTest.status==="failed"?"Retry test email":"Send test email"}</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">One accepted or unresolved test per Toronto day ({gmailTest.date}). Automatic sending is unchanged.</p>
        {gmailTest.status==="accepted"&&<p role="status" className="mt-2 text-sm font-semibold text-emerald-800">Accepted by Gmail. Check your Inbox or Sent mail to confirm receipt.</p>}
        {["sending","uncertain"].includes(gmailTest.status)&&<p className="mt-2 text-sm text-amber-800">A test is pending or its result is uncertain. Check Gmail; another test today is blocked to avoid duplicates.</p>}
        {gmailTest.error&&<p role="alert" className="mt-2 text-sm text-red-800">{gmailTest.error}</p>}
        {gmailTest.status==="failed"&&!gmailTest.retryAllowed&&<p className="mt-2 text-xs text-slate-600">Wait one minute after the failed attempt, then Refresh to retry.</p>}
      </div>}
      {current&&channel==="whatsapp"&&!ready&&<div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
        <h2 className="font-bold text-slate-800">WhatsApp configuration check</h2>
        <p className="mt-1 text-sm text-slate-600">Check the missing or invalid settings in the active Production deployment. No tokens or credential values are shown.</p>
        <ul className="mt-3 space-y-2 text-xs sm:text-sm">
          {Object.entries(current.config.whatsappConfigChecks??{}).map(([name,valid])=><li key={name} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span className="break-all font-mono text-slate-700">{name}</span>
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${valid?"bg-green-100 text-green-800":"bg-amber-200 text-amber-900"}`}>{valid?"Configured":"Missing or invalid"}</span>
          </li>)}
        </ul>
        <p className="mt-3 text-xs text-slate-500">This checks configuration format only. A real test message is required to verify Meta authorization and receipt.</p>
      </div>}
      {ready&&channel==="whatsapp"&&<p className="mt-2 text-xs text-slate-500">English templates configured for {current?.config.whatsappApprovedCounts.join(", ")} cleaning(s) per message.</p>}
      {ready&&channel==="whatsapp"&&<div className="mt-4 rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="font-bold text-[#1F4E79]">WhatsApp delivery tracking</h2>
            <p className="mt-1 text-xs text-slate-600">{current?.config.whatsappWebhookConfigured?"Webhook credentials configured. Delivery is only confirmed by a real Meta status event.":"Webhook credentials are missing. Configure Meta callbacks before enabling automatic WhatsApp."}</p>
          </div>
          <button className={button} disabled={busy} onClick={()=>void checkHealth()}>Check Meta connection</button>
        </div>
        {health&&<div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">
          {health.ok?<><p className="font-semibold">Sender ending in {health.senderSuffix} · {health.status}</p>
            {health.entities?.map((item,index)=><p className="mt-1 text-xs" key={index}>{item.type}: {item.status}{item.codes.length?` · Error codes: ${item.codes.join(", ")}`:""}</p>)}
            <p className="mt-2 text-xs text-slate-600">This read-only check does not prove message delivery.</p>
          </>:<p role="alert" className="text-red-800">{health.reason}</p>}
        </div>}
      </div>}
      <button className={button+" mt-3"} disabled={busy||(!automatic&&!autoAllowed)} onClick={()=>{if(automatic||confirm("Enable daily automatic sending for all recipients who have given permission?"))void perform({action:"automatic",channel,enabled:!automatic});}}>{automatic?"Turn automatic sending off":"Turn automatic sending on"}</button>
      {ready&&!autoAllowed&&<p className="mt-2 text-xs text-amber-700">{channel==="whatsapp"&&!current?.config.whatsappWebhookConfigured?"Automatic WhatsApp requires webhook credentials and explicit server authorization.":"Automatic sending also requires explicit server authorization."}</p>}
      <p className="mt-1 text-xs text-slate-500">Automatic reminders use tomorrow’s schedule at 22:00 UTC (5 PM winter / 6 PM summer in Toronto). Changes made after dispatch require a separate follow-up.</p>
      <p className="mt-1 text-xs text-slate-500">Review existing non-Airbnb jobs before sending: their two stored times are shown as service start and end. Blank or invalid times remain unspecified.</p>
      {showSettings&&<div className="mt-5 max-h-80 overflow-y-auto divide-y divide-slate-100 border-t border-slate-100 pr-2">
        <p className="py-3 text-xs text-slate-500">Enable a recipient only after they agree to receive {channel==="whatsapp"?"work schedules via WhatsApp":"cleaning reminders by email"}. You can disable them at any time.</p>
        {current?.contacts[channel].map(c=><label key={c.id} className="flex cursor-pointer items-center justify-between gap-4 py-3 text-sm"><span><strong>{c.name}</strong><span className="block text-xs text-slate-500">{c.address||"No contact saved"}</span></span><input type="checkbox" className="h-5 w-5 accent-[#2E7BBE]" disabled={busy||(!c.address&&!c.enabled)} checked={c.enabled} onChange={e=>{if(e.target.checked&&!confirm(`Confirm that ${c.name} has agreed to receive these messages.`)) return;void perform({action:"preference",channel,recipientId:c.id,recipientAddress:c.address,enabled:e.target.checked});}}/></label>)}
      </div>}
    </section>
    {error&&<div role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-800">{error}</div>}
    {notice&&<div role="status" className="rounded-xl bg-blue-50 p-4 text-sm text-blue-900">{notice}</div>}
    {!!missing?.length&&<div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Check missing recipients for schedule IDs: {missing.join(", ")}.</div>}
    {busy&&!current&&<p className="text-sm text-slate-500">Preparing reminders…</p>}
    {current&&!drafts.length&&<div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-slate-500">No scheduled cleanings for these recipients on this date.</div>}
    <div className="grid gap-4 xl:grid-cols-2">
      {drafts.map(d=><article key={d.recipientId} className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-black text-[#1F4E79]">{d.name}</h2><p className="text-sm text-slate-500">{d.address||"Missing contact"} · {d.scheduleIds.length} cleaning(s)</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${deliveryColor(d.delivery)}`}>{deliveryLabel(d.delivery)}</span></div>
        <MessagePreview message={d.copyMessage} channel={d.channel}/>
        {!d.enabled&&<p className="mt-3 text-xs text-amber-700">Recipient permission is off.</p>}
        {d.issue&&<p className="mt-3 text-xs text-amber-700">{d.issue}</p>}
        {d.delivery?.error&&<p className="mt-3 text-xs text-red-700">{d.delivery.error}</p>}
        {d.delivery?.wa_status==="failed"&&<p role="alert" className="mt-3 text-sm text-red-800">{d.delivery.wa_error_code?`Meta error ${d.delivery.wa_error_code}. `:""}{whatsappFailure(d.delivery.wa_error_code)} The original attempt is preserved; no automatic retry.</p>}
        {d.delivery?.channel==="whatsapp"&&d.delivery.status==="accepted"&&!d.delivery.wa_status&&<p className="mt-3 text-xs text-amber-700">Waiting for Meta's delivery status. Earlier attempts may not receive a callback retroactively. Do not resend without confirming the original outcome.</p>}
        {d.delivery?.wa_status_at&&<p className="mt-2 text-xs text-slate-500">Meta status at {new Date(d.delivery.wa_status_at).toLocaleString("en-CA",{timeZone:"America/Toronto"})} (Toronto)</p>}
        {d.delivery?.status==="sending"||d.delivery?.status==="uncertain"?<p className="mt-3 text-xs text-amber-700">{isGmail?"Check Gmail Sent mail.":"Check the provider dashboard."} Sending again is blocked to prevent duplicates.</p>:null}
        {d.changedAfterSend&&<p className="mt-3 text-xs font-bold text-amber-700">The schedule or contact changed since the attempt. Review and follow up manually.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button className={button} onClick={async()=>{try{await navigator.clipboard.writeText(d.copyMessage);setNotice("Message copied.");}catch{setError("Could not copy. Select the message text manually.");}}}><Copy className="mr-1 inline h-4 w-4"/>Copy</button>
          <button className="rounded-xl bg-[#2E7BBE] px-4 py-2 text-sm font-bold text-white disabled:opacity-40" disabled={busy||!ready||!d.enabled||!!d.issue||!!d.delivery||date<torontoDate()} onClick={()=>{if(confirm(`Send this exact message to ${d.name}?`))void perform({action:"send",channel,recipientId:d.recipientId,fingerprint:d.fingerprint});}}><Send className="mr-1 inline h-4 w-4"/>Send {channel==="whatsapp"?"WhatsApp":"email"}</button>
          {d.delivery?.status==="failed"&&!d.delivery.wa_event_id&&<button className={button} disabled={busy} onClick={()=>{if(confirm(isGmail?"Have you checked Gmail Sent mail and verified this message was NOT accepted?":"Have you verified in the provider dashboard that this message was NOT accepted?"))void perform({action:"reset-failed",channel,recipientId:d.recipientId,confirmed:true});}}>Clear failed attempt</button>}
        </div>
      </article>)}
    </div>
    {!!current?.deliveries.filter(d=>d.channel===channel).length&&<section className="rounded-3xl border border-slate-200 bg-white p-5"><h2 className="font-black text-[#1F4E79]">Delivery history for this date</h2>{current.deliveries.filter(d=>d.channel===channel).map(d=><details key={d.recipient_id} className="mt-3 rounded-xl border border-slate-100 p-3 text-sm"><summary className="cursor-pointer font-semibold">{current.contacts[channel].find(c=>c.id===d.recipient_id)?.name||`Recipient #${d.recipient_id}`} · {deliveryLabel(d)} · {new Date(d.wa_status_at||d.updated_at).toLocaleString("en-CA",{timeZone:"America/Toronto"})}</summary><pre className="mt-2 whitespace-pre-wrap break-words font-sans text-xs text-slate-600">{d.message}</pre>{(d.provider_id||d.wa_event_id)&&<p className="mt-2 break-all text-xs text-slate-500">Provider ID: {d.provider_id||d.wa_event_id}</p>}{d.wa_error_code&&<p className="mt-2 text-xs text-red-700">Meta error {d.wa_error_code}</p>}</details>)}</section>}
  </main>;
}
