import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {createHmac} from "node:crypto";
import vm from "node:vm";
import ts from "typescript";
import * as format from "../lib/communication-format.ts";

const require=createRequire(import.meta.url);
const compile=path=>ts.transpileModule(readFileSync(new URL(path,import.meta.url),"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText;
const webhookJs=compile("../app/api/communications/whatsapp-webhook/route.ts");
const commJs=compile("../lib/communications.ts");
const routeJs=compile("../app/api/communications/route.ts");
const env={
  WHATSAPP_APP_SECRET:"test-not-real-app-secret",WHATSAPP_WEBHOOK_VERIFY_TOKEN:"a-long-test-verify-token-not-a-real-secret",
  WHATSAPP_BUSINESS_ACCOUNT_ID:"246810",WHATSAPP_PHONE_NUMBER_ID:"123456",
  WHATSAPP_ACCESS_TOKEN:"test-not-real-access-token",WHATSAPP_GRAPH_VERSION:"v25.0",
  WHATSAPP_SERVICE_TEMPLATE_LANGUAGE:"en_US",WHATSAPP_APPROVED_SERVICE_COUNTS:"1,2,3,4,5",AUTO_WHATSAPP_ENABLED:"false"
};
const endpoint="https://example.com/api/communications/whatsapp-webhook";
function setup({overrides={},fail=false,health,office=true}={}){
  const state={rpc:[],fetch:[],logs:[]};
  const db={
    async rpc(name,args){state.rpc.push({name,args:JSON.parse(JSON.stringify(args))});return {data:!fail,error:fail?{message:"private-error"}:null};},
    from(){throw new Error("Status endpoint must not query messages or send");}
  };
  const sandbox={
    require:name=>({"server-only":{},"@/lib/supabaseAdmin":{supabaseAdmin:db},"@/lib/communication-format":format,
      "@/lib/auth/authorization":{requireOfficeSession:async()=>office},"next/server":{NextResponse:Response}}[name]??require(name)),
    process:{env:{...env,...overrides}},Buffer,URL,URLSearchParams,AbortSignal,Request,Response,
    console:{error:(...a)=>state.logs.push(a.join(" "))},
    fetch:async(url,options)=>{state.fetch.push({url,options});return health?health():Response.json({display_phone_number:"+1 416 555 0101",health_status:{can_send_message:"AVAILABLE",entities:[]}});}
  };
  function run(js,dependencies){
    const module={exports:{}};
    vm.runInNewContext(js,{...sandbox,module,exports:module.exports,require:name=>dependencies?.[name]??sandbox.require(name)});
    return module.exports;
  }
  const comm=run(commJs);
  return {webhook:run(webhookJs),comm,route:run(routeJs,{"@/lib/communications":comm}),state};
}
const status=(overrides={})=>({id:"wamid.example-status",status:"failed",timestamp:"1798600000",recipient_id:"14165550101",
  biz_opaque_callback_data:"purespace-delivery:42",errors:[{code:131042,title:"private raw error",error_data:{details:"secret data"}}],...overrides});
const payload=(events=[status()],account=env.WHATSAPP_BUSINESS_ACCOUNT_ID,phone=env.WHATSAPP_PHONE_NUMBER_ID)=>({
  object:"whatsapp_business_account",entry:[{id:account,changes:[{field:"messages",value:{messaging_product:"whatsapp",metadata:{phone_number_id:phone},statuses:events,messages:[{text:{body:"private inbound chat"}}]}}]}]
});
function signed(body,secret=env.WHATSAPP_APP_SECRET){
  const raw=typeof body==="string"?body:JSON.stringify(body);
  return new Request(endpoint,{method:"POST",headers:{"x-hub-signature-256":"sha256="+createHmac("sha256",secret).update(raw).digest("hex")},body:raw});
}
test("Webhook handshake returns exact challenge only to the configured verification token",async()=>{
  const {webhook,state}=setup();
  const request=token=>new Request(endpoint+"?hub.mode=subscribe&hub.challenge=123456&hub.verify_token="+encodeURIComponent(token));
  const good=await webhook.GET(request(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN));
  assert.equal(good.status,200);assert.equal(await good.text(),"123456");
  assert.equal((await webhook.GET(request("wrong"))).status,403);
  assert.equal((await setup({overrides:{WHATSAPP_WEBHOOK_VERIFY_TOKEN:""}}).webhook.GET(request(""))).status,503);
  assert.equal(state.rpc.length,0);assert.equal(state.fetch.length,0);
});
test("Unsigned, tampered and unavailable webhook requests never access the database",async()=>{
  const app=setup();
  assert.equal((await app.webhook.POST(new Request(endpoint,{method:"POST",body:JSON.stringify(payload())}))).status,403);
  assert.equal((await app.webhook.POST(signed(payload(),"fake-secret"))).status,403);
  assert.equal((await app.webhook.POST(signed("{"))).status,400);
  assert.equal((await setup({overrides:{WHATSAPP_APP_SECRET:""}}).webhook.POST(signed(payload()))).status,503);
  assert.equal(app.state.rpc.length,0);assert.equal(app.state.fetch.length,0);
});
test("Only signed statuses from the configured account and phone can update matched attempts",async()=>{
  const app=setup();
  for(const body of [payload([status()],"wrong"),payload([status()],env.WHATSAPP_BUSINESS_ACCOUNT_ID,"wrong"),
    payload([status({id:"bad"}),status({status:"invalid"}),status({recipient_id:"<unsafe>"}),status({recipient_type:"group"})]),payload([])]){
    assert.equal((await app.webhook.POST(signed(body))).status,200);
  }
  assert.equal(app.state.rpc.length,0);
  const result=await app.webhook.POST(signed(payload([status(),status({status:"read",id:"wamid.second",recipient_id:undefined,biz_opaque_callback_data:undefined})])));
  assert.equal(result.status,200);
  assert.deepEqual(app.state.rpc[0],{name:"record_whatsapp_delivery_status",args:{p_message_id:"wamid.example-status",p_delivery_hint:42,p_recipient:"14165550101",p_status:"failed",p_epoch:1798600000,p_error_code:131042}});
  assert.equal(app.state.rpc[1].args.p_delivery_hint,null);assert.equal(app.state.rpc[1].args.p_recipient,null);assert.equal(app.state.rpc[1].args.p_error_code,null);
  assert.ok(!JSON.stringify(app.state).includes("private inbound chat"));
  assert.ok(!JSON.stringify(app.state).includes("private raw error"));
  assert.equal(app.state.fetch.length,0);
});
test("Database failure returns retryable HTTP status without sending or logging private data",async()=>{
  const app=setup({fail:true});
  assert.equal((await app.webhook.POST(signed(payload()))).status,500);
  assert.deepEqual(app.state.logs,["WhatsApp status could not be recorded"]);
  assert.equal(app.state.fetch.length,0);
});
test("Meta connection check uses GET only and redacts raw error text, full numbers, token and unknown status values",async()=>{
  const app=setup({health:()=>Response.json({display_phone_number:"+1 416 555 0101",health_status:{can_send_message:"BLOCKED",entities:[{entity_type:"WABA",can_send_message:"BLOCKED",errors:[{error_code:141006,error_description:"private"}, {error_code:"not-a-code"}]},{entity_type:"untrusted",can_send_message:"untrusted-secret",errors:[]}]}})});
  const result=await app.comm.checkWhatsAppHealth();
  assert.equal(result.ok,true);assert.equal(result.senderSuffix,"0101");assert.equal(result.status,"BLOCKED");
  assert.deepEqual(JSON.parse(JSON.stringify(result.entities)),[{type:"WABA",status:"BLOCKED",codes:[141006]},{type:"OTHER",status:"UNKNOWN",codes:[]}]);
  assert.equal(app.state.fetch.length,1);
  assert.equal(app.state.fetch[0].options.method,"GET");
  assert.match(app.state.fetch[0].url,/fields=display_phone_number,health_status$/);
  for(const value of ["private","untrusted-secret",env.WHATSAPP_ACCESS_TOKEN,"416 555"])assert.ok(!JSON.stringify(result).includes(value));
  assert.equal(app.state.rpc.length,0);
});
test("Health check is office-only; automatic WhatsApp requires webhook credentials and explicit server authorization",async()=>{
  const app=setup({office:false});
  const req=()=>new Request("https://example.com/api/communications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"check-whatsapp-health"})});
  assert.equal((await app.route.POST(req())).status,401);assert.equal(app.state.fetch.length,0);
  const allowed=setup();
  assert.equal((await allowed.route.POST(req())).status,200);assert.equal(allowed.state.fetch.length,1);
  assert.equal(allowed.comm.communicationConfig().autoWhatsAppAllowed,false);
  assert.equal(setup({overrides:{AUTO_WHATSAPP_ENABLED:"true",WHATSAPP_APP_SECRET:""}}).comm.communicationConfig().autoWhatsAppAllowed,false);
  assert.equal(setup({overrides:{AUTO_WHATSAPP_ENABLED:"true"}}).comm.communicationConfig().autoWhatsAppAllowed,true);
});
test("Migration uses a constrained service-role-only update and preserves reservations",()=>{
  const sql=readFileSync(new URL("../supabase/migrations/20261230_whatsapp_delivery_status.sql",import.meta.url),"utf8");
  assert.match(sql,/REVOKE ALL ON FUNCTION[^\n]+FROM PUBLIC, anon, authenticated/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION[^\n]+TO service_role/);
  assert.match(sql,/d\.provider_id=p_message_id/);
  assert.match(sql,/d\.id=p_delivery_hint AND p_recipient IS NOT NULL/);
  assert.match(sql,/incoming_rank > \(CASE d\.wa_status/);
  assert.match(sql,/SET wa_status = p_status/);
  assert.doesNotMatch(sql,/DELETE FROM|INSERT INTO|SET status\s*=/i);
});
