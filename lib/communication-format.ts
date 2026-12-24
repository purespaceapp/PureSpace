export type Cleaning = {
  id: number;
  property_id: number;
  employee_id: number | null;
  cleaning_date: string;
  checkout_time: string | null;
  checkin_time: string | null;
  service_type: string | null;
  notes: string | null;
  status: string;
};
export type CleaningProperty = { id: number; name: string; address: string | null; owner_id: number | null };
export type Assignment = { schedule_id: number; employee_id: number };
export type Contact = { id: number; name: string; address: string; enabled: boolean };
export type Channel = "whatsapp" | "email";
export type MessageDraft = {
  channel: Channel; recipientId: number; name: string; address: string; enabled: boolean;
  date: string; scheduleIds: number[]; message: string; copyMessage: string;
  parameters: string[]; issue: string | null; templateName: string | null;
};

export function torontoDate(now = new Date(), offsetDays = 0): string {
  const parts = new Intl.DateTimeFormat("en-US", {timeZone:"America/Toronto", year:"numeric", month:"2-digit", day:"2-digit"}).formatToParts(now);
  const value = (key: string) => Number(parts.find(p => p.type === key)?.value);
  return new Date(Date.UTC(value("year"), value("month") - 1, value("day") + offsetDays)).toISOString().slice(0,10);
}
export function isDate(date: unknown): date is string {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const value = new Date(date + "T00:00:00Z");
  return !Number.isNaN(value.getTime()) && value.toISOString().slice(0,10) === date;
}
export function positiveId(value: unknown): number {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}
export function assignedEmployees(schedule: Cleaning, assignments: Assignment[]): number[] {
  const rows = assignments.filter(a => Number(a.schedule_id) === Number(schedule.id));
  return [...new Set((rows.length ? rows.map(a => a.employee_id) : [schedule.employee_id]).map(positiveId).filter(Boolean))];
}
export function schedulesWithUnavailableCleaners(
  schedules: Cleaning[], assignments: Assignment[], availableIds: number[]
): number[] {
  const available = new Set(availableIds);
  return schedules.filter(schedule => {
    const ids = assignedEmployees(schedule, assignments);
    return !ids.length || ids.some(id => !available.has(id));
  }).map(schedule => Number(schedule.id));
}
export function phoneNumber(raw: string): string {
  const text = raw.trim();
  if (!/^[+\d\s().-]+$/.test(text)) return "";
  let digits = text.replace(/\D/g, "");
  if (!text.startsWith("+") && digits.length === 10) digits = "1" + digits;
  if (!text.startsWith("+") && !(digits.length === 11 && digits.startsWith("1"))) return "";
  return /^[1-9]\d{7,14}$/.test(digits) ? "+" + digits : "";
}
// The calendar stores text; accept both the current 24-hour input
// and older 12-hour strings without guessing invalid values.
export function timeMinutes(time: string | null): number | null {
  const raw = (time ?? "").trim();
  const twelve = /^(\d{1,2}):(\d{2})\s*([AP])M$/i.exec(raw);
  if (twelve) {
    const h = Number(twelve[1]), m = Number(twelve[2]);
    if (h < 1 || h > 12 || m > 59) return null;
    return (h % 12 + (twelve[3].toUpperCase() === "P" ? 12 : 0)) * 60 + m;
  }
  const match = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(raw);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}
export function timeLabel(time: string | null, lang: "en" | "es"): string {
  const minutes = timeMinutes(time);
  if (minutes === null) return lang === "es" ? "Sin confirmar" : "Not specified";
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
const oneLine = (value: string | null | undefined) => (value ?? "").replace(/\s+/g," ").trim();
// The main calendar uses legacy checkout_time/checkin_time columns for the
// two manually entered times. Do not infer a time from hours or reservations.
export function serviceTimeLabels(serviceType: string | null | undefined): readonly [string, string] {
  const service = oneLine(serviceType).toLowerCase();
  return service === "airbnb cleaning" || service === "airbnb"
    ? ["Guest checkout", "Guest check-in"]
    : ["Service start", "Service end"];
}
function dayLabel(date: string) {
  return new Intl.DateTimeFormat("en-CA", {dateStyle:"full", timeZone:"UTC"}).format(new Date(date+"T12:00:00Z"));
}
function propertyLabel(property: CleaningProperty | undefined, id: number): string {
  const name = oneLine(property?.name), address = oneLine(property?.address);
  const normalize = (value: string) => value.toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ").trim();
  if (name && address && normalize(name) === normalize(address)) return address;
  return [name,address].filter(Boolean).join(" — ") || "Property #" + id;
}

// Meta accepts line breaks in a template body, not in the replacement text.
// Each size uses its own fixed, approved English template with a block per job.
export const MAX_WHATSAPP_JOBS = 5;
export function whatsappTemplateName(count: number): string | null {
  return Number.isInteger(count) && count >= 1 && count <= MAX_WHATSAPP_JOBS
    ? `purespace_cleaner_schedule_v2_en_${count}` : null;
}
function scheduleBody(count: number): string {
  const blocks = Array.from({length:count},(_,index)=>{
    const p=3+5*index;
    return `*Cleaning ${index+1} — {{${p}}}*\nService type: {{${p+1}}}\nFrom: {{${p+2}}}\nUntil: {{${p+3}}}\nAdditional notes: {{${p+4}}}`;
  });
  return `*PURESPACE CLEANING — DAILY SCHEDULE*\n\nHi {{1}},\n\nHere is your cleaning schedule for {{2}}. All times are local to Toronto.\n\n${blocks.join("\n\n")}\n\nPlease confirm receipt and let us know if you have any concerns.\n\nThank you,\n*PURESPACE Cleaning*`;
}
export function whatsappTemplateBody(count: number): string {
  if (!whatsappTemplateName(count)) throw new Error("No approved-format template for this cleaning count.");
  return scheduleBody(count);
}
export function renderWhatsAppBody(body: string, parameters: string[]): string {
  // A replacement callback avoids interpreting dollar signs or placeholder-looking
  // sequences inside names, addresses and notes.
  return body.replace(/\{\{(\d+)\}\}/g, (_, n) => parameters[Number(n)-1] ?? "");
}
export function approvedWhatsAppCounts(raw: string | undefined): number[] {
  return [...new Set((raw ?? "").split(",").map(part=>Number(part.trim())).filter(count=>whatsappTemplateName(count)!==null))];
}
export function makeDraft(channel: Channel, contact: Contact, date: string, jobs: Cleaning[], properties: CleaningProperty[]): MessageDraft {
  const sorted = [...jobs].sort((a,b) => (timeMinutes(a.checkout_time) ?? 1440) - (timeMinutes(b.checkout_time) ?? 1440) || a.id-b.id);
  const address = channel === "whatsapp" ? phoneNumber(contact.address) : contact.address.trim();
  const label = dayLabel(date);
  const name = oneLine(contact.name) || "there";
  const blocks = sorted.map(job => {
    const property = properties.find(p => Number(p.id) === Number(job.property_id));
    const [startLabel, endLabel] = serviceTimeLabels(job.service_type);
    return {
      startLabel, endLabel,
      location: propertyLabel(property, job.property_id),
      service: oneLine(job.service_type) || "Cleaning service",
      checkout: timeLabel(job.checkout_time,"en"),
      checkin: timeLabel(job.checkin_time,"en"),
      notes: oneLine(job.notes) || "None",
    };
  });
  const templateName = channel==="whatsapp" ? whatsappTemplateName(sorted.length) : null;
  const parameters = channel==="whatsapp"
    ? [name,label,...blocks.flatMap(entry => [entry.location,entry.service,`${entry.startLabel} (${entry.checkout})`,`${entry.endLabel} (${entry.checkin})`,entry.notes])]
    : [];
  // Copy/preview can handle any number of cleanings, even when there is no
  // approved fixed-size provider template. The actual WhatsApp template uses
  // exactly this same body and one-line replacements.
  const message = channel === "whatsapp"
    ? renderWhatsAppBody(scheduleBody(sorted.length),parameters)
    : `Hi ${name},\n\nThis is a friendly reminder that PURESPACE will be servicing the following properties on ${label}.\n\n${blocks.map((entry,index)=>`${index+1}. ${entry.location}\n${entry.startLabel}: ${entry.checkout}\n${entry.endLabel}: ${entry.checkin}`).join("\n\n")}\n\nThe times above reflect the recorded schedule for each service. Please let us know if there are any changes or special instructions.\n\nThank you for choosing PURESPACE.\n\nKind regards,\nPURESPACE Cleaning`;
  let issue: string | null = null;
  if (channel === "whatsapp" ? !address : !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(address)) issue = "Missing or invalid contact.";
  else if (!sorted.length) issue = "No scheduled cleanings.";
  else if (sorted.some(j => !properties.some(p => Number(p.id) === Number(j.property_id)))) issue = "Missing property details.";
  else if (channel === "whatsapp" && !templateName) issue = "More than five cleanings. Copy the complete schedule and send it manually.";
  else if (channel === "whatsapp" && message.length > 1000) issue = "Too long for an automatic WhatsApp message. Copy the full schedule instead.";
  return {channel,recipientId:contact.id,name,address,enabled:contact.enabled,date,scheduleIds:sorted.map(j=>Number(j.id)),message,copyMessage:message,parameters,templateName,issue};
}
