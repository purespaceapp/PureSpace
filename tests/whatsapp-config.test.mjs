import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import vm from "node:vm";
import ts from "typescript";
import * as format from "../lib/communication-format.ts";
const require=createRequire(import.meta.url);
const js=ts.transpileModule(readFileSync(new URL("../lib/communications.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const env={
  WHATSAPP_ACCESS_TOKEN:"stub-private-token",
  WHATSAPP_PHONE_NUMBER_ID:"123456789",
  WHATSAPP_GRAPH_VERSION:"v25.0",
  WHATSAPP_SERVICE_TEMPLATE_LANGUAGE:"en_US",
  WHATSAPP_APPROVED_SERVICE_COUNTS:"1,2,3,4,5",
  AUTO_WHATSAPP_ENABLED:"false"
};
const cleaner={id:3,name:"Cleaner",address:"4165550101",enabled:true};
const date="2027-01-06";
const job={id:41,property_id:12,employee_id:3,cleaning_date:date,checkout_time:"11:00",checkin_time:"16:00",service_type:"Regular Cleaning",notes:"",status:"Scheduled"};
const draft={...format.makeDraft("whatsapp",cleaner,date,[job],[{id:12,name:"Test Property",address:"1 Example Street",owner_id:7}]),delivery:null};
function setup(overrides={}){
  const state={calls:[],requests:[],updates:[]};
  const db={from(table){
    state.calls.push(table);
    return {
      select(){return this;},eq(){return this;},
      async maybeSingle(){
        if(table==="communication_preferences")return {data:{enabled:true,recipient_address:draft.address}};
        if(table==="employees")return {data:{phone:cleaner.address,status:"Active"}};
        throw new Error("Unexpected DB call");
      },
      insert(){return {select(){return this;},async single(){return {data:{id:1}}}};},
      update(data){state.updates.push(data);return {async eq(){return {error:null};}};},
    };
  }};
  const module={exports:{}};
  const dependencies={"server-only":{},"@/lib/supabaseAdmin":{supabaseAdmin:db},"@/lib/communication-format":format};
  vm.runInNewContext(js,{module,exports:module.exports,require:name=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),
    process:{env:{...env,...overrides}},Buffer,URLSearchParams,AbortSignal,console,
    fetch:async(url,options)=>{state.requests.push({url,options});return Response.json({messages:[{id:"stub-accepted"}]});}
  });
  return {...module.exports,state};
}
test("WhatsApp config identifies every required variable without exposing their contents",async()=>{
  const app=setup();
  const config=app.communicationConfig();
  assert.equal(config.whatsappReady,true);
  assert.equal(config.autoWhatsAppAllowed,false);
  const keys=Object.keys(config.whatsappConfigChecks);
  assert.equal(keys.length,5);
  for(const key of keys)assert.equal(config.whatsappConfigChecks[key],true);
  assert.ok(!JSON.stringify(config).includes(env.WHATSAPP_ACCESS_TOKEN));
  for(const [key,value] of [
    ["WHATSAPP_ACCESS_TOKEN",""],["WHATSAPP_ACCESS_TOKEN","token with invalid space"],["WHATSAPP_PHONE_NUMBER_ID","not-an-id"],
    ["WHATSAPP_GRAPH_VERSION","25"],["WHATSAPP_SERVICE_TEMPLATE_LANGUAGE","invalid"],["WHATSAPP_APPROVED_SERVICE_COUNTS","garbage"]
  ]){
    const failed=setup({[key]:value});
    const cfg=failed.communicationConfig();
    assert.equal(cfg.whatsappReady,false,key);
    assert.equal(cfg.whatsappConfigChecks[key],false,key);
    assert.equal((await failed.sendCommunication(draft)).status,"skipped");
    assert.equal(failed.state.calls.length,0);
    assert.equal(failed.state.requests.length,0);
  }
});
test("Whitespace around copied WhatsApp variables is normalized consistently for validation and actual request",async()=>{
  const app=setup(Object.fromEntries(Object.entries(env).filter(([k])=>k.startsWith("WHATSAPP_")).map(([k,v])=>[k,"  "+v+"\n"])));
  const cfg=app.communicationConfig();
  assert.equal(cfg.whatsappReady,true);
  assert.equal(cfg.whatsappLanguage,"en_US");
  assert.equal((await app.sendCommunication(draft)).status,"accepted");
  const request=app.state.requests[0];
  assert.equal(request.url,"https://graph.facebook.com/v25.0/123456789/messages");
  assert.equal(request.options.headers.Authorization,"Bearer stub-private-token");
  assert.equal(request.options.redirect,"error");
  const payload=JSON.parse(request.options.body);
  assert.equal(payload.template.name,"purespace_cleaner_schedule_v2_en_1");
  assert.equal(payload.template.language.code,"en_US");
  assert.equal(payload.to,"14165550101");
  assert.ok(!JSON.stringify(app.state.updates).includes(env.WHATSAPP_ACCESS_TOKEN));
});
test("Invalid language does not expose the supplied value, and no auto flag is silently enabled",()=>{
  const config=setup({WHATSAPP_SERVICE_TEMPLATE_LANGUAGE:"accidentally-pasted-secret",AUTO_WHATSAPP_ENABLED:"true"}).communicationConfig();
  assert.equal(config.whatsappReady,false);
  assert.equal(config.autoWhatsAppAllowed,false);
  assert.equal(config.whatsappLanguage,"unconfigured");
  assert.ok(!JSON.stringify(config).includes("accidentally-pasted-secret"));
});
