import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { assignedEmployees, makeDraft, phoneNumber, schedulesWithUnavailableCleaners, approvedWhatsAppCounts, whatsappTemplateName, type Assignment, type Channel, type Cleaning, type CleaningProperty, type Contact, type MessageDraft } from "@/lib/communication-format";

const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";

type ProviderResult = {
  status: "accepted" | "failed" | "uncertain";
  providerId: string | null;
  errorMessage: string | null;
};

// Only a single plain ASCII mailbox is allowed in a MIME header.
// No display names, address lists, control characters, or header injection.
function validGmailAddress(address: string) {
  if (address.length > 254 || /[\x00-\x20\x7f-\uffff]/.test(address)) return false;
  const parts = address.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  return local.length <= 64 &&
    /^[A-Za-z0-9!#$%&'+*/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'+*/=?^_`{|}~-]+)*$/.test(local) &&
    /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(domain);
}

function gmailCredentials() {
  const clientId = process.env.GMAIL_CLIENT_ID?.trim();
  const clientSecret = process.env.GMAIL_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN?.trim();
  const sender = process.env.GMAIL_SENDER_EMAIL?.trim();
  return clientId && clientSecret && refreshToken && sender && validGmailAddress(sender)
    ? {clientId, clientSecret, refreshToken, sender} : null;
}

// Prepare a UTF-8 plain-text email. All headers are fixed or validated,
// and the body is encoded separately before Gmail's outer base64url encoding.
function gmailRaw(sender: string, to: string, date: string, message: string) {
  if (!validGmailAddress(sender) || !validGmailAddress(to) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("Invalid email envelope.");
  }
  const subject = Buffer.from(`PURESPACE | Cleaning reminder – ${date}`, "utf8").toString("base64");
  const body = Buffer.from(message.replace(/\r\n|\r|\n/g, "\r\n"), "utf8").toString("base64");
  const mime = [
    `From: PureSpace Cleaning <${sender}>`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${subject}?=`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    body.match(/.{1,76}/g)?.join("\r\n") || "",
    "",
  ].join("\r\n");
  return Buffer.from(mime, "utf8").toString("base64url");
}

async function sendGmailReminder(draft: MessageDraft): Promise<ProviderResult> {
  const credentials = gmailCredentials();
  const failed = (errorMessage: string): ProviderResult => ({status:"failed",providerId:null,errorMessage});
  const uncertain = (errorMessage: string): ProviderResult => ({status:"uncertain",providerId:null,errorMessage});
  if (!credentials) return failed("Gmail configuration is incomplete. No email was sent.");
  let raw: string;
  try {
    raw = gmailRaw(credentials.sender, draft.address, draft.date, draft.message);
  } catch {
    return failed("Invalid Gmail email envelope. No email was sent.");
  }
  let accessToken: string;
  // A refresh failure is definitively pre-send. Never expose Google's raw
  // response, the refresh token, the client secret, or the access token.
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token",{
      method:"POST", headers:{"Content-Type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({
        client_id:credentials.clientId, client_secret:credentials.clientSecret,
        refresh_token:credentials.refreshToken, grant_type:"refresh_token",
      }).toString(),
      redirect:"error", cache:"no-store", signal:AbortSignal.timeout(10000),
    });
    if (!tokenResponse.ok) return failed(`Gmail authorization failed (HTTP ${tokenResponse.status}). No email was sent.`);
    const token = await tokenResponse.json().catch(()=>null);
    if (typeof token?.access_token !== "string" || !token.access_token || /[\s\x00-\x1f\x7f]/.test(token.access_token)) {
      return failed("Gmail did not return a usable access token. No email was sent.");
    }
    if (token.scope !== undefined && (typeof token.scope !== "string" || !token.scope.split(/\s+/).includes(GMAIL_SEND_SCOPE))) {
      return failed("Gmail send permission is missing. No email was sent.");
    }
    accessToken = token.access_token;
  } catch {
    return failed("Gmail authorization was unavailable. No email was sent.");
  }

  // After this boundary, a timeout, missing ID, or server error could mean
  // Google accepted the message. Never retry automatically.
  try {
    const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method:"POST", headers:{Authorization:`Bearer ${accessToken}`,"Content-Type":"application/json"},
      body:JSON.stringify({raw}), redirect:"error", cache:"no-store", signal:AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      const message = `Gmail HTTP ${response.status}.`;
      return response.status >= 500 || response.status === 408 || response.status < 400
        ? uncertain(message+" Check Sent mail before following up.")
        : failed(message+" Gmail rejected the send request. Verify before clearing the failed attempt.");
    }
    const result = await response.json().catch(()=>null);
    if (typeof result?.id !== "string" || !result.id.trim()) return uncertain("Gmail returned no message ID. Check Sent mail before following up.");
    return {status:"accepted",providerId:result.id,errorMessage:null};
  } catch {
    return uncertain("Gmail send response was unavailable. Check Sent mail before following up.");
  }
}

export function communicationConfig() {
  const whatsappApprovedCounts = approvedWhatsAppCounts(process.env.WHATSAPP_APPROVED_SERVICE_COUNTS);
  const whatsappLanguage = process.env.WHATSAPP_SERVICE_TEMPLATE_LANGUAGE || "en_US";
  const whatsappReady = Boolean(["en", "en_US", "en_GB"].includes(whatsappLanguage) && process.env.WHATSAPP_ACCESS_TOKEN && /^\d+$/.test(process.env.WHATSAPP_PHONE_NUMBER_ID || "") && /^v\d+\.\d+$/.test(process.env.WHATSAPP_GRAPH_VERSION || "") && whatsappApprovedCounts.length);
  const selectedEmailProvider = process.env.OWNER_EMAIL_PROVIDER?.trim() || "resend";
  const emailProvider = selectedEmailProvider === "gmail" || selectedEmailProvider === "resend" ? selectedEmailProvider : "unconfigured";
  const emailReady = emailProvider === "gmail" ? Boolean(gmailCredentials()) : emailProvider === "resend" && Boolean(process.env.RESEND_API_KEY && process.env.REMINDER_FROM_EMAIL);
  return { whatsappReady, whatsappLanguage, emailReady, emailProvider, whatsappApprovedCounts, autoWhatsAppAllowed: whatsappReady && process.env.AUTO_WHATSAPP_ENABLED === "true", autoEmailAllowed: emailReady && process.env.AUTO_OWNER_EMAIL_ENABLED === "true" };
}
function fingerprint(draft: MessageDraft) {
  return createHash("sha256").update(JSON.stringify([draft.channel,draft.recipientId,draft.address,draft.date,draft.scheduleIds,draft.message,draft.templateName,draft.parameters])).digest("hex");
}

export async function communicationOverview(date: string) {
  const [scheduleResult, propertyResult, employeeResult, ownerResult, prefsResult, deliveryResult, settingsResult] = await Promise.all([
    db.from("schedule").select("id, property_id, employee_id, cleaning_date, checkout_time, checkin_time, service_type, notes, status").eq("cleaning_date",date).eq("status","Scheduled").order("id"),
    db.from("properties").select("id, name, address, owner_id").order("id"),
    db.from("employees").select("id, name, phone, status").order("name"),
    db.from("owners").select("id, name, email").order("name"),
    db.from("communication_preferences").select("channel, recipient_id, enabled, recipient_address"),
    db.from("communication_deliveries").select("channel, recipient_id, status, provider_id, error, updated_at, message, recipient_address, schedule_ids").eq("cleaning_date",date),
    db.from("communication_settings").select("channel,auto_enabled"),
  ]);
  for (const result of [scheduleResult,propertyResult,employeeResult,ownerResult,prefsResult,deliveryResult,settingsResult]) {
    if (result.error) throw result.error;
    // Supabase default response limit. Fail closed rather than sending incomplete schedules.
    if ((result.data?.length ?? 0) >= 1000) throw new Error("Result limit reached. Contact office support before sending.");
  }
  const schedules = (scheduleResult.data ?? []) as Cleaning[];
  const properties = (propertyResult.data ?? []) as CleaningProperty[];
  let assignments: Assignment[] = [];
  if (schedules.length) {
    const result = await db.from("schedule_assignments").select("schedule_id, employee_id").in("schedule_id", schedules.map(s=>s.id));
    if (result.error) throw result.error;
    if ((result.data?.length ?? 0) >= 1000) throw new Error("Assignment limit reached.");
    assignments = (result.data ?? []) as Assignment[];
  }
  const prefs = prefsResult.data ?? [];
  const deliveries = deliveryResult.data ?? [];
  function enabled(channel: Channel,id: number,address:string) {
    const normalized=channel==="whatsapp"?phoneNumber(address):address.trim().toLowerCase();
    return Boolean(normalized && prefs.some(p=>p.channel===channel && Number(p.recipient_id)===id && p.enabled && p.recipient_address===normalized));
  }
  const cleaners: Contact[] = (employeeResult.data ?? []).filter(e=>e.status!=="Inactive").map(e=>({id:Number(e.id),name:e.name,address:e.phone || "",enabled:enabled("whatsapp",Number(e.id),e.phone||"")}));
  const owners: Contact[] = (ownerResult.data ?? []).map(o=>({id:Number(o.id),name:o.name,address:o.email || "",enabled:enabled("email",Number(o.id),o.email||"")}));
  const drafts: MessageDraft[] = [];
  for (const cleaner of cleaners) {
    const jobs = schedules.filter(s=>assignedEmployees(s,assignments).includes(cleaner.id));
    if (jobs.length) {
      const draft = makeDraft("whatsapp",cleaner,date,jobs,properties);
      if (draft.address && cleaners.filter(c=>phoneNumber(c.address)===draft.address).length > 1) draft.issue = "This phone number is shared by multiple cleaners. Verify the correct recipient before sending.";
      const provider = communicationConfig();
      if (!draft.issue && provider.whatsappReady && !provider.whatsappApprovedCounts.includes(draft.scheduleIds.length)) {
        draft.issue = "The English template for this number of cleanings is not approved/configured yet. Copy the message or approve the template first.";
      }
      drafts.push(draft);
    }
  }
  for (const owner of owners) {
    const jobs = schedules.filter(s=>properties.some(p=>Number(p.id)===Number(s.property_id) && Number(p.owner_id)===owner.id));
    if (jobs.length) {
      const draft=makeDraft("email",owner,date,jobs,properties);
      if(draft.address && owners.filter(o=>o.address.trim().toLowerCase()===draft.address.toLowerCase()).length>1)draft.issue="This email belongs to multiple owner records. Verify the correct recipient before sending.";
      if(communicationConfig().emailProvider==="gmail" && !validGmailAddress(draft.address))draft.issue="Enter one valid owner email address for Gmail.";
      drafts.push(draft);
    }
  }
  const unmatchedCleaners = schedulesWithUnavailableCleaners(schedules, assignments, cleaners.map(c=>c.id));
  const unmatchedOwners = schedules.filter(s=>!properties.some(p=>Number(p.id)===Number(s.property_id) && owners.some(o=>o.id===Number(p.owner_id)))).map(s=>s.id);
  const providerConfig=communicationConfig();
  const config={...providerConfig, autoWhatsApp:providerConfig.autoWhatsAppAllowed && Boolean(settingsResult.data?.find(s=>s.channel==="whatsapp")?.auto_enabled), autoEmail:providerConfig.autoEmailAllowed && Boolean(settingsResult.data?.find(s=>s.channel==="email")?.auto_enabled)};
  return {date, config, contacts:{whatsapp:cleaners,email:owners}, unmatchedCleaners, unmatchedOwners,
    drafts:drafts.map(d=>{
      const delivery = deliveries.find(x=>x.channel===d.channel && Number(x.recipient_id)===d.recipientId);
      return {...d,fingerprint:fingerprint(d),delivery:delivery??null,changedAfterSend:Boolean(delivery && (delivery.message!==d.message || delivery.recipient_address!==d.address || JSON.stringify(delivery.schedule_ids)!==JSON.stringify(d.scheduleIds)))};
    }),
    deliveries,
  };
}
type Draft = Awaited<ReturnType<typeof communicationOverview>>["drafts"][number];

export async function sendCommunication(draft: Draft, automatic=false) {
  const config = communicationConfig();
  if (!draft.enabled || draft.issue || !(draft.channel==="whatsapp" ? config.whatsappReady : config.emailReady)) return {status:"skipped",reason:draft.issue || "Recipient consent or provider configuration is missing."};
  if (draft.channel==="whatsapp" && (
    !draft.templateName ||
    draft.templateName!==whatsappTemplateName(draft.scheduleIds.length) ||
    !config.whatsappApprovedCounts.includes(draft.scheduleIds.length)
  )) return {status:"skipped",reason:"The matching English WhatsApp template is not configured."};
  if (draft.channel==="email" && config.emailProvider==="gmail" && !validGmailAddress(draft.address)) return {status:"skipped",reason:"Enter one valid owner email address for Gmail."};
  if (draft.delivery) return {status:"skipped",reason:"A send attempt already exists for this recipient and date."};
  if(automatic){
    const settings=await db.from("communication_settings").select("auto_enabled").eq("channel",draft.channel).maybeSingle();
    if(settings.error)throw settings.error;
    if(!settings.data?.auto_enabled||!(draft.channel==="whatsapp"?config.autoWhatsAppAllowed:config.autoEmailAllowed))return {status:"skipped",reason:"Automatic sending is off."};
  }

  const preference=await db.from("communication_preferences").select("enabled,recipient_address").eq("channel",draft.channel).eq("recipient_id",draft.recipientId).maybeSingle();
  if(preference.error)throw preference.error;
  const normalized=draft.channel==="whatsapp"?draft.address:draft.address.toLowerCase();
  if(!preference.data?.enabled||preference.data.recipient_address!==normalized)return {status:"skipped",reason:"Recipient permission changed."};
  if(draft.channel==="whatsapp"){
    const contact=await db.from("employees").select("phone,status").eq("id",draft.recipientId).maybeSingle();
    if(contact.error)throw contact.error;
    if(!contact.data||contact.data.status==="Inactive"||phoneNumber(contact.data.phone||"")!==normalized)return {status:"skipped",reason:"Cleaner contact changed."};
  }else{
    const contact=await db.from("owners").select("email").eq("id",draft.recipientId).maybeSingle();
    if(contact.error)throw contact.error;
    if(!contact.data||String(contact.data.email||"").trim().toLowerCase()!==normalized)return {status:"skipped",reason:"Owner contact changed."};
  }

  // Reserve a unique delivery BEFORE calling the provider. Concurrent cron/manual requests cannot duplicate it.
  const {data: row,error: reserveError} = await db.from("communication_deliveries").insert({
    channel:draft.channel,recipient_id:draft.recipientId,cleaning_date:draft.date,recipient_address:draft.address,
    schedule_ids:draft.scheduleIds,message:draft.message,status:"sending"
  }).select("id").single();
  if (reserveError?.code==="23505") return {status:"skipped",reason:"A send attempt already exists."};
  if (reserveError || !row) throw reserveError || new Error("Could not reserve delivery.");

  let status: "accepted" | "failed" | "uncertain" = "uncertain";
  let providerId: string | null = null;
  let errorMessage: string | null = null;
  try {
    if (draft.channel==="email" && config.emailProvider==="gmail") {
      ({status,providerId,errorMessage}=await sendGmailReminder(draft));
    } else {
      const whatsapp = draft.channel==="whatsapp";
      const url = whatsapp ? `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages` : "https://api.resend.com/emails";
      const body = whatsapp ? {
        messaging_product:"whatsapp", to:draft.address.slice(1), type:"template", template:{
          name:draft.templateName, language:{code:config.whatsappLanguage}, components:[{type:"body",parameters:draft.parameters.map(value=>({type:"text",text:value}))}]
        }
      } : {from:process.env.REMINDER_FROM_EMAIL,to:[draft.address],subject:`PURESPACE | Cleaning reminder – ${draft.date}`,text:draft.message};
      const response = await fetch(url,{method:"POST",headers:{
        Authorization:`Bearer ${whatsapp ? process.env.WHATSAPP_ACCESS_TOKEN : process.env.RESEND_API_KEY}`,
        "Content-Type":"application/json",
        ...(!whatsapp ? {"Idempotency-Key":`purespace-owner-${draft.recipientId}-${draft.date}`} : {}),
      },body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
      const result = await response.json().catch(()=>null);
      if (response.ok) {
        providerId = whatsapp ? result?.messages?.[0]?.id ?? null : result?.id ?? null;
        status = providerId ? "accepted" : "uncertain";
        if (!providerId) errorMessage = "Provider returned no message ID. Verify delivery before retrying.";
      } else {
        status = response.status >= 500 || response.status === 408 ? "uncertain" : "failed";
        const code = result?.error?.code;
        errorMessage = `Provider HTTP ${response.status}${typeof code === "number" ? " (code " + code + ")" : ""}. Verify provider dashboard.`;
      }
    }
  } catch {
    errorMessage = "Provider response was unavailable. Verify delivery before sending again.";
  }

  const {error:updateError} = await db.from("communication_deliveries").update({status,provider_id:providerId,error:errorMessage,updated_at:new Date().toISOString()}).eq("id",row.id);
  if (updateError) throw updateError;
  return {status,reason:errorMessage};
}
