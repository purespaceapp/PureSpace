import test from "node:test";
import assert from "node:assert/strict";
import {torontoDate,isDate,assignedEmployees,phoneNumber,timeLabel,makeDraft,schedulesWithUnavailableCleaners,whatsappTemplateBody,whatsappTemplateName,renderWhatsAppBody,approvedWhatsAppCounts} from "../lib/communication-format.ts";
import {validateHomeItems} from "../lib/home-inventory-format.ts";

const schedule={id:41,property_id:12,employee_id:3,cleaning_date:"2026-12-24",checkout_time:"11:00:00",checkin_time:"15:00:00",service_type:"Regular Cleaning",notes:"Take extra towels",status:"Scheduled"};
const second={...schedule,id:42,checkout_time:"09:00:00",property_id:13};
const properties=[{id:12,name:"Condo A",address:"1 Example Street",owner_id:7},{id:13,name:"Condo B",address:"2 Example Street",owner_id:7}];
test("Toronto date works over midnight, DST and month/year boundaries",()=>{
  assert.equal(torontoDate(new Date("2026-12-23T02:00:00Z")), "2026-12-22");
  assert.equal(torontoDate(new Date("2026-12-31T23:00:00Z"),1), "2027-01-01");
  assert.equal(torontoDate(new Date("2026-03-08T04:30:00Z"),1),"2026-03-08");
  assert.equal(torontoDate(new Date("2026-07-01T03:30:00Z"),1),"2026-07-01");
  assert.equal(isDate("2026-02-30"),false);
});
test("assignment rows are authoritative; legacy is fallback; no duplicate cleaner",()=>{
  assert.deepEqual(assignedEmployees(schedule,[{schedule_id:41,employee_id:5},{schedule_id:41,employee_id:6},{schedule_id:41,employee_id:5}]),[5,6]);
  assert.deepEqual(assignedEmployees(schedule,[]),[3]);
  assert.deepEqual(assignedEmployees({...schedule,employee_id:null},[]),[]);
});
test("valid phone and time rendering, no invented times",()=>{
  assert.equal(phoneNumber("(416) 555-0101"),"+14165550101");
  assert.equal(phoneNumber("+593 99 123 4567"),"+593991234567");
  assert.equal(phoneNumber("not a number"),"");
  assert.equal(phoneNumber("4165550101 ext 123"),"");
  assert.equal(timeLabel("00:05:00","en"),"12:05 AM");
  assert.equal(timeLabel("15:30:00","en"),"3:30 PM");
  assert.equal(timeLabel(null,"es"),"Sin confirmar");
});
test("cleaner preview groups and sorts all work without changing it",()=>{
  const d=makeDraft("whatsapp",{id:3,name:"Cleaner",address:"4165550101",enabled:true},"2026-12-24",[schedule,second],properties);
  assert.deepEqual(d.scheduleIds,[42,41]);
  assert.ok(d.message.includes("Condo A"));
  assert.ok(d.message.includes("Condo B"));
  assert.ok(d.message.includes("Take extra towels"));
  assert.equal(d.issue,null);
  assert.ok(d.copyMessage.includes("\n\n*Cleaning 2"));
  assert.ok(d.parameters.every(p=>!p.includes("\n")));
});
test("owner gets grouping and times but no private notes",()=>{
  const d=makeDraft("email",{id:7,name:"Owner",address:"owner@example.com",enabled:true},"2026-12-24",[schedule,second],properties);
  assert.equal(d.issue,null);
  assert.deepEqual(d.scheduleIds,[42,41]);
  assert.ok(d.message.includes("Condo A")&&d.message.includes("Condo B"));
  assert.ok(d.message.includes("11:00 AM")&&d.message.includes("3:00 PM"));
  assert.ok(!d.message.includes("Take extra towels"));
});
test("missing contacts and oversize WhatsApp templates block provider sends",()=>{
  const c={id:3,name:"Cleaner",address:"invalid",enabled:true};
  assert.ok(makeDraft("whatsapp",c,"2026-12-24",[schedule],properties).issue);
  assert.ok(makeDraft("whatsapp",{...c,address:"4165550101"},"2026-12-24",[{...schedule,notes:"a".repeat(2000)}],properties).issue);
});
const item={category:"Kitchen",name:"Plates",quantity:8,expected:8,condition:"Good",notes:""};
test("inventory preserves actual counts and does not mark unchecked as missing",()=>{
  assert.deepEqual(validateHomeItems([item]),[item]);
  const unchecked={...item,name:"Mugs",quantity:null,condition:"Not checked"};
  assert.equal(validateHomeItems([item,unchecked])[1].quantity,null);
});
test("inventory rejects invalid, inconsistent and duplicate counts",()=>{
  assert.throws(()=>validateHomeItems([{...item,quantity:-1}]));
  assert.throws(()=>validateHomeItems([{...item,quantity:1.2}]));
  assert.throws(()=>validateHomeItems([{...item,quantity:2}]));
  assert.throws(()=>validateHomeItems([{...item,quantity:null}]));
  assert.throws(()=>validateHomeItems([item,item]));
  assert.throws(()=>validateHomeItems([{...item,quantity:null,condition:"Not checked"}]));
  assert.equal(validateHomeItems([{...item,quantity:2,condition:"Missing"}])[0].quantity,2);
});

test("legacy 12-hour times render and sort consistently without inventing a missing time",()=>{
  assert.equal(timeLabel("11:15 AM","en"),"11:15 AM");
  assert.equal(timeLabel("04:00 PM","en"),"4:00 PM");
  assert.equal(timeLabel("12:00 AM","en"),"12:00 AM");
  assert.equal(timeLabel("25:10","es"),"Sin confirmar");
  assert.equal(timeLabel("13:10 PM","es"),"Sin confirmar");
  const jobs=[{...schedule,id:41,checkout_time:"11:00 AM"},{...second,id:42,checkout_time:"9:00"},{...second,id:43,checkout_time:""}];
  const draft=makeDraft("whatsapp",{id:3,name:"Test",address:"4165550101",enabled:true},"2026-12-24",jobs,properties);
  assert.deepEqual(draft.scheduleIds,[42,41,43]);
});
test("missing or archived member of a multi-cleaner job is reported to Office",()=>{
  assert.deepEqual(schedulesWithUnavailableCleaners([schedule,second],[{schedule_id:41,employee_id:5},{schedule_id:41,employee_id:6}], [3,5]),[41]);
  assert.deepEqual(schedulesWithUnavailableCleaners([schedule,second],[{schedule_id:41,employee_id:5},{schedule_id:41,employee_id:6}], [3,5,6]),[]);
});

test("English professional schedule uses separate lines and removes duplicate property addresses",()=>{
  const p=[{id:12,name:"1 Example Street",address:"1 Example Street",owner_id:7},{...properties[1]}];
  const d=makeDraft("whatsapp",{id:3,name:"Cleaner",address:"4165550101",enabled:true},"2026-12-24",[schedule,second],p);
  assert.ok(d.message.includes("Thursday, December 24, 2026"));
  assert.ok(d.message.includes("Hi Cleaner,"));
  assert.ok(d.message.includes("*Cleaning 2 — 1 Example Street*\nService type: Regular Cleaning\nFrom: Service start (11:00 AM)\nUntil: Service end (3:00 PM)"));
  assert.equal(d.message.match(/1 Example Street/g)?.length,1);
  assert.ok(!d.message.includes("Horario"));
  assert.equal(d.message,d.copyMessage);
  assert.equal(d.templateName,"purespace_cleaner_schedule_v2_en_2");
  assert.equal(d.message,renderWhatsAppBody(whatsappTemplateBody(2),d.parameters));
});
test("approved template variants preserve all blocks and only use line-free parameters",()=>{
  for(let n=1;n<=5;n++){
    const jobs=Array.from({length:n},(_,i)=>({...schedule,id:100+i,notes:"First line\nSecond line\t  $5"}));
    const draft=makeDraft("whatsapp",{id:3,name:"Cleaner",address:"4165550101",enabled:true},"2026-12-24",jobs,properties);
    assert.equal(draft.templateName,whatsappTemplateName(n));
    assert.equal(draft.parameters.length,2+5*n);
    assert.ok(draft.parameters.every(v=>v.length>0&&!/[\r\n\t]/.test(v)));
    assert.equal(draft.message,renderWhatsAppBody(whatsappTemplateBody(n),draft.parameters));
    assert.equal((draft.message.match(/\*Cleaning \d+ — /g)||[]).length,n);
    assert.ok(whatsappTemplateBody(n).length<=1024);
  }
  assert.deepEqual(approvedWhatsAppCounts("1,2,2,5,0,6,garbage"),[1,2,5]);
  assert.deepEqual(approvedWhatsAppCounts(undefined),[]);
});
test("long or unsupported schedules remain complete for copying and are blocked from automatic sending",()=>{
  const jobs=Array.from({length:6},(_,i)=>({...schedule,id:100+i}));
  const draft=makeDraft("whatsapp",{id:3,name:"Cleaner",address:"4165550101",enabled:true},"2026-12-24",jobs,properties);
  assert.equal(draft.templateName,null);
  assert.ok(draft.issue);
  assert.ok(draft.copyMessage.includes("*Cleaning 6"));
  const email=makeDraft("email",{id:7,name:"Owner",address:"owner@example.com",enabled:true},"2026-12-24",jobs,properties);
  assert.equal(email.issue,null);
  assert.ok(email.message.includes("6. Condo A"));
  assert.ok(!email.message.includes(schedule.notes));
});

test("unapproved English template size cannot reserve a delivery or contact WhatsApp", async ()=>{
  const {readFileSync}=await import("node:fs");
  const ts=(await import("typescript")).default;
  const vm=await import("node:vm");
  const {createRequire}=await import("node:module");
  const require=createRequire(import.meta.url);
  const format=await import("../lib/communication-format.ts");
  const module={exports:{}};
  const source=readFileSync(new URL("../lib/communications.ts",import.meta.url),"utf8");
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  let databaseCalls=0,networkCalls=0;
  const env={WHATSAPP_ACCESS_TOKEN:"fake",WHATSAPP_PHONE_NUMBER_ID:"123",WHATSAPP_GRAPH_VERSION:"v23.0",WHATSAPP_APPROVED_SERVICE_COUNTS:"1"};
  const dependencies={"server-only":{},"@/lib/supabaseAdmin":{supabaseAdmin:{from(){databaseCalls++;throw new Error("Unexpected DB call");}}},"@/lib/communication-format":format};
  vm.runInNewContext(js,{module,exports:module.exports,require:name=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),process:{env},console,fetch:()=>{networkCalls++;throw new Error("Unexpected network call");}});
  assert.equal(module.exports.communicationConfig().whatsappReady,true);
  env.WHATSAPP_APPROVED_COUNTS="1,2,3,4,5";
  delete env.WHATSAPP_APPROVED_SERVICE_COUNTS;
  assert.equal(module.exports.communicationConfig().whatsappReady,false);
  env.WHATSAPP_APPROVED_SERVICE_COUNTS="1";
  env.WHATSAPP_SERVICE_TEMPLATE_LANGUAGE="es";
  assert.equal(module.exports.communicationConfig().whatsappReady,false);
  env.WHATSAPP_SERVICE_TEMPLATE_LANGUAGE="en";
  assert.equal(module.exports.communicationConfig().whatsappLanguage,"en");
  assert.equal(module.exports.communicationConfig().whatsappReady,true);
  const draft=makeDraft("whatsapp",{id:3,name:"Cleaner",address:"4165550101",enabled:true},"2026-12-24",[schedule,second],properties);
  const result=await module.exports.sendCommunication({...draft,delivery:null});
  assert.equal(result.status,"skipped");
  assert.match(result.reason,/matching English/);
  assert.equal(databaseCalls,0);
  assert.equal(networkCalls,0);
});


test("mixed Airbnb, residential and office jobs have appropriate time labels without inventing times",()=>{
  const airbnb={...schedule,service_type:"Airbnb Cleaning",checkout_time:"11:00",checkin_time:"16:00",notes:"Private instructions"};
  const regular={...second,service_type:"Regular Cleaning",checkout_time:"09:00",checkin_time:"13:00"};
  const office={...schedule,id:43,service_type:"Office Cleaning",checkout_time:null,checkin_time:""};
  const jobs=[airbnb,regular,office];
  const d=makeDraft("whatsapp",{id:3,name:"Cleaner",address:"4165550101",enabled:true},"2026-12-24",jobs,properties);
  assert.deepEqual(d.scheduleIds,[42,41,43]);
  assert.match(d.message,/Service type: Regular Cleaning\nFrom: Service start \(9:00 AM\)\nUntil: Service end \(1:00 PM\)/);
  assert.match(d.message,/Service type: Airbnb Cleaning\nFrom: Guest checkout \(11:00 AM\)\nUntil: Guest check-in \(4:00 PM\)/);
  assert.match(d.message,/Service type: Office Cleaning\nFrom: Service start \(Not specified\)\nUntil: Service end \(Not specified\)/);
  assert.equal(d.message,renderWhatsAppBody(whatsappTemplateBody(3),d.parameters));
  assert.equal(d.issue,null);
  const e=makeDraft("email",{id:7,name:"Owner",address:"owner@example.com",enabled:true},"2026-12-24",jobs,properties);
  assert.match(e.message,/Guest checkout: 11:00 AM\nGuest check-in: 4:00 PM/);
  assert.match(e.message,/Service start: 9:00 AM\nService end: 1:00 PM/);
  assert.match(e.message,/Service start: Not specified\nService end: Not specified/);
  assert.ok(!e.message.includes("Private instructions"));
  assert.equal(airbnb.checkout_time,"11:00");
});

test("all main calendar service types produce correct labels",()=>{
  for(const type of ["Regular Cleaning","Deep Cleaning","Move-Out Cleaning","Office Cleaning","Other"]){
    const draft=makeDraft("whatsapp",{id:3,name:"Cleaner",address:"4165550101",enabled:true},"2026-12-24",[{...schedule,service_type:type}],properties);
    assert.ok(draft.message.includes(`Service type: ${type}\nFrom: Service start (11:00 AM)\nUntil: Service end (3:00 PM)`));
    assert.ok(!draft.message.includes("Guest"));
  }
});
