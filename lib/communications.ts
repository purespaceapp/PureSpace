import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { assignedEmployees, makeDraft, phoneNumber, torontoDate, schedulesWithUnavailableCleaners, approvedWhatsAppCounts, whatsappTemplateName, type Assignment, type Channel, type Cleaning, type CleaningProperty, type Contact, type MessageDraft } from "@/lib/communication-format";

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
function gmailRaw(sender: string, to: string, date: string, message: string, testEmail = false) {
  if (!validGmailAddress(sender) || !validGmailAddress(to) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("Invalid email envelope.");
  }
  const subject = Buffer.from(testEmail ? "PURESPACE | Gmail connection test" : `PURESPACE | Cleaning reminder – ${date}`, "utf8").toString("base64");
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

async function sendGmailReminder(draft: Pick<MessageDraft, "address" | "date" | "message">, testEmail = false): Promise<ProviderResult> {
  const credentials = gmailCredentials();
  const failed = (errorMessage: string): ProviderResult => ({status:"failed",providerId:null,errorMessage});
  const uncertain = (errorMessage: string): ProviderResult => ({status:"uncertain",providerId:null,errorMessage});
  if (!credentials) return failed("Gmail configuration is incomplete. No email was sent.");
  let raw: string;
  try {
    raw = gmailRaw(credentials.sender, draft.address, draft.date, draft.message, testEmail);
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

// Keep actual credentials server-only. Configuration diagnostics expose only
// variable names and booleans, never their contents or token-derived values.
function whatsappSettings() {
  const accessToken=process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
  const phoneNumberId=process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";
  const graphVersion=process.env.WHATSAPP_GRAPH_VERSION?.trim() || "";
  const requestedLanguage=process.env.WHATSAPP_SERVICE_TEMPLATE_LANGUAGE?.trim() || "en_US";
  const approvedCounts=approvedWhatsAppCounts(process.env.WHATSAPP_APPROVED_SERVICE_COUNTS);
  const languageValid=["en","en_US","en_GB"].includes(requestedLanguage);
  const checks={
    WHATSAPP_ACCESS_TOKEN:Boolean(accessToken && !/\s/.test(accessToken)),
    WHATSAPP_PHONE_NUMBER_ID:/^\d+$/.test(phoneNumberId),
    WHATSAPP_GRAPH_VERSION:/^v\d+\.\d+$/.test(graphVersion),
    WHATSAPP_SERVICE_TEMPLATE_LANGUAGE:languageValid,
    WHATSAPP_APPROVED_SERVICE_COUNTS:approvedCounts.length>0,
  };
  return {accessToken,phoneNumberId,graphVersion,language:languageValid?requestedLanguage:"unconfigured",approvedCounts,checks,ready:Object.values(checks).every(Boolean)};
}

export function communicationConfig() {
  const settings=whatsappSettings();
  const whatsappReady=settings.ready;
  const whatsappLanguage=settings.language;
  const whatsappApprovedCounts=settings.approvedCounts;
  const whatsappConfigChecks=settings.checks;
  const whatsappWebhookConfigured=Boolean(process.env.WHATSAPP_APP_SECRET?.trim() &&
    /^\d+$/.test(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim()||"") &&
    (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim().length??0)>=32);
  const selectedEmailProvider = process.env.OWNER_EMAIL_PROVIDER?.trim() || "resend";
  const emailProvider = selectedEmailProvider === "gmail" || selectedEmailProvider === "resend" ? selectedEmailProvider : "unconfigured";
  const emailReady = emailProvider === "gmail" ? Boolean(gmailCredentials()) : emailProvider === "resend" && Boolean(process.env.RESEND_API_KEY && process.env.REMINDER_FROM_EMAIL);
  return { whatsappReady, whatsappLanguage, emailReady, emailProvider, whatsappApprovedCounts, whatsappConfigChecks, whatsappWebhookConfigured, autoWhatsAppAllowed: whatsappReady && whatsappWebhookConfigured && process.env.AUTO_WHATSAPP_ENABLED === "true", autoEmailAllowed: emailReady && process.env.AUTO_OWNER_EMAIL_ENABLED === "true" };
}
// Read-only Meta check. Does not open conversations or send any messages.
export async function checkWhatsAppHealth() {
  const settings=whatsappSettings();
  if (!settings.ready) return {ok:false,reason:"WhatsApp configuration is incomplete."};
  const allowed=["AVAILABLE","LIMITED","BLOCKED"];
  const safeStatus=(value:unknown)=>typeof value==="string"&&allowed.includes(value)?value:"UNKNOWN";
  try {
    const response=await fetch(`https://graph.facebook.com/${settings.graphVersion}/${settings.phoneNumberId}?fields=display_phone_number,health_status`,{
      method:"GET",headers:{Authorization:`Bearer ${settings.accessToken}`},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000),
    });
    const result=await response.json().catch(()=>null);
    if (!response.ok) {
      const code=Number.isSafeInteger(result?.error?.code)?result.error.code:null;
      return {ok:false,reason:`Meta HTTP ${response.status}${code!==null?` (code ${code})`:""}. No message was sent.`};
    }
    const health=result?.health_status;
    const suffix=typeof result?.display_phone_number==="string"?result.display_phone_number.replace(/\D/g,"").slice(-4):"";
    const entities=Array.isArray(health?.entities)?health.entities.slice(0,20).map((item: {entity_type?:unknown;can_send_message?:unknown;errors?:unknown})=>({
      type:typeof item?.entity_type==="string"&&["PHONE_NUMBER","WABA","BUSINESS","APP","MESSAGE_TEMPLATE","MESSAGING_ACCOUNT"].includes(item.entity_type)?item.entity_type:"OTHER",
      status:safeStatus(item?.can_send_message),
      codes:Array.isArray(item?.errors)?item.errors.slice(0,20).map((error)=>Number(error?.error_code??error?.code)).filter((code)=>Number.isSafeInteger(code)&&code>0&&code<=2147483647):[],
    })):[];
    return {ok:true,senderSuffix:/^\d{4}$/.test(suffix)?suffix:"unknown",status:safeStatus(health?.can_send_message),entities};
  } catch {
    return {ok:false,reason:"Meta health response unavailable. No message was sent."};
  }
}
// ID 0 is reserved exclusively for internal tests. Real recipients are positive
// IDs; the existing delivery uniqueness constraint prevents concurrent tests.
// No owner, property, schedule, invoice, or preference row is created.
const GMAIL_TEST_RECIPIENT_ID = 0;
const GMAIL_TEST_RETRY_DELAY_MS = 60_000;
type GmailTestInfo = {
  address: string;
  date: string;
  status: "not_sent" | "sending" | "accepted" | "failed" | "uncertain" | "unavailable";
  error: string | null;
  updatedAt: string | null;
  retryAllowed: boolean;
};

async function gmailTestInfo(): Promise<GmailTestInfo | null> {
  const credentials = gmailCredentials();
  if (communicationConfig().emailProvider !== "gmail" || !credentials) return null;
  const date = torontoDate();
  const info: GmailTestInfo = {address:credentials.sender,date,status:"not_sent",error:null,updatedAt:null,retryAllowed:false};
  try {
    const {data,error}=await db.from("communication_deliveries")
      .select("status,error,updated_at,recipient_address")
      .eq("channel","email").eq("recipient_id",GMAIL_TEST_RECIPIENT_ID).eq("cleaning_date",date).maybeSingle();
    if (error) throw error;
    if (!data) return info;
    if (!["sending","accepted","failed","uncertain"].includes(data.status)) throw new Error("Invalid test status.");
    return {
      ...info,status:data.status as GmailTestInfo["status"],error:data.error??null,updatedAt:data.updated_at,
      retryAllowed:data.status==="failed" && Date.now()-new Date(data.updated_at).getTime()>=GMAIL_TEST_RETRY_DELAY_MS,
    };
  } catch {
    // A diagnostic read failure must not block normal owner reminders.
    return {...info,status:"unavailable",error:"Test history is unavailable. Refresh before sending."};
  }
}

export async function sendGmailTest(expectedAddress: unknown, confirmed: boolean, retryFailed = false) {
  const skipped = (reason: string) => ({status:"skipped",reason});
  const credentials = gmailCredentials();
  if (!confirmed) return skipped("Confirm the internal test first.");
  if (communicationConfig().emailProvider !== "gmail" || !credentials) return skipped("Gmail is not configured.");
  if (expectedAddress !== credentials.sender) return skipped("The configured Gmail address changed. Refresh and confirm again.");

  // Ignore the calendar date, any recipient ID and any user-provided message.
  // The configured business Gmail is both sender and sole destination.
  const address = credentials.sender;
  const date = torontoDate();
  const message = "Hello PureSpace Team,\n\nThis is an internal test of your Gmail connection in PureSpace Communications.\n\nNo customer reminder or cleaning was created. Automatic sending settings have not been changed.\n\nThank you,\nPureSpace Cleaning";
  const attempt={channel:"email",recipient_id:GMAIL_TEST_RECIPIENT_ID,cleaning_date:date,recipient_address:address,schedule_ids:[],message,status:"sending"};
  const reserved=await db.from("communication_deliveries").insert(attempt).select("id").single();
  let id=reserved.data?.id;
  if (reserved.error?.code==="23505") {
    if (!retryFailed) return skipped("A test attempt already exists for today. Refresh to check its status.");
    // Only a definitively failed attempt can be reclaimed, after a cooldown.
    // The state change is atomic, so two staff members cannot reclaim it twice.
    const reclaimed=await db.from("communication_deliveries").update({
      recipient_address:address,message,status:"sending",provider_id:null,error:null,updated_at:new Date().toISOString(),
    }).eq("channel","email").eq("recipient_id",GMAIL_TEST_RECIPIENT_ID).eq("cleaning_date",date)
      .eq("status","failed").lt("updated_at",new Date(Date.now()-GMAIL_TEST_RETRY_DELAY_MS).toISOString()).select("id").maybeSingle();
    if (reclaimed.error) throw new Error("Could not reserve the Gmail test retry.");
    if (!reclaimed.data) return skipped("This test cannot be retried yet. Check its status and Gmail Sent mail; wait one minute after a confirmed failure.");
    id=reclaimed.data.id;
  } else if (reserved.error || !id) {
    throw new Error("Could not reserve the internal Gmail test.");
  }

  const result=await sendGmailReminder({address,date,message},true);
  const {error}=await db.from("communication_deliveries").update({
    status:result.status,provider_id:result.providerId,error:result.errorMessage,updated_at:new Date().toISOString(),
  }).eq("id",id).eq("recipient_id",GMAIL_TEST_RECIPIENT_ID).eq("channel","email");
  if (error) throw new Error("Could not record the Gmail test result. Check Gmail before trying again.");
  return {
    status:result.status,
    reason:result.status==="accepted" ? "Gmail accepted the internal test. Check your business Inbox or Sent mail to confirm receipt." : result.errorMessage,
  };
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
    db.from("communication_deliveries").select("channel, recipient_id, status, provider_id, error, updated_at, message, recipient_address, schedule_ids, wa_status, wa_status_at, wa_error_code, wa_event_id").eq("cleaning_date",date),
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
  const deliveries = (deliveryResult.data ?? []).filter(d=>Number(d.recipient_id)>0).map(d=>{
    // Only display an event linked to this precise Meta message. A signed early
    // callback can also resolve an uncertain POST with no returned provider ID.
    const matched=d.channel==="whatsapp" && d.wa_event_id && (!d.provider_id||d.wa_event_id===d.provider_id);
    return {...d,wa_status:matched?d.wa_status:null,wa_status_at:matched?d.wa_status_at:null,wa_error_code:matched?d.wa_error_code:null,wa_event_id:matched?d.wa_event_id:null};
  });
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
  return {date, config, gmailTest:await gmailTestInfo(), contacts:{whatsapp:cleaners,email:owners}, unmatchedCleaners, unmatchedOwners,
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
      const settings = whatsapp ? whatsappSettings() : null;
      const url = settings ? `https://graph.facebook.com/${settings.graphVersion}/${settings.phoneNumberId}/messages` : "https://api.resend.com/emails";
      const body = whatsapp ? {
        messaging_product:"whatsapp", to:draft.address.slice(1), type:"template", biz_opaque_callback_data:`purespace-delivery:${row.id}`, template:{
          name:draft.templateName, language:{code:config.whatsappLanguage}, components:[{type:"body",parameters:draft.parameters.map(value=>({type:"text",text:value}))}]
        }
      } : {from:process.env.REMINDER_FROM_EMAIL,to:[draft.address],subject:`PURESPACE | Cleaning reminder – ${draft.date}`,text:draft.message};
      const response = await fetch(url,{method:"POST",headers:{
        Authorization:`Bearer ${settings ? settings.accessToken : process.env.RESEND_API_KEY}`,
        "Content-Type":"application/json",
        ...(!whatsapp ? {"Idempotency-Key":`purespace-owner-${draft.recipientId}-${draft.date}`} : {}),
      },body:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(12000)});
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
