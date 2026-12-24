import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import vm from "node:vm";
import ts from "typescript";
import * as format from "../lib/communication-format.ts";

const require=createRequire(import.meta.url);
const source=readFileSync(new URL("../lib/communications.ts",import.meta.url),"utf8");
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const scope="https://www.googleapis.com/auth/gmail.send";
const date="2026-12-24";
const address="owner@example.com";
const fakeEnv={
  OWNER_EMAIL_PROVIDER:"gmail",
  GMAIL_CLIENT_ID:"fake-client",
  GMAIL_CLIENT_SECRET:"fake-secret",
  GMAIL_REFRESH_TOKEN:"fake-refresh",
  GMAIL_SENDER_EMAIL:"business@example.com",
  AUTO_OWNER_EMAIL_ENABLED:"false",
  // A selected but incomplete Gmail provider must never fall back to Resend.
  RESEND_API_KEY:"fake-resend",REMINDER_FROM_EMAIL:"resend@example.com",
};
const draft={
  ...format.makeDraft("email",{id:7,name:"José",address,enabled:true},date,
    [{id:41,property_id:12,employee_id:3,cleaning_date:date,checkout_time:"11:00",checkin_time:"16:00",service_type:"Airbnb Cleaning",notes:"Private cleaner note",status:"Scheduled"}],
    [{id:12,name:"Casa Á",address:"1 Example Street",owner_id:7}]),
  delivery:null,
};
const tokenOk=()=>Response.json({access_token:"fake-access",scope,token_type:"Bearer"});
const sendOk=()=>Response.json({id:"gmail-message-123"});
const fail=(status)=>Response.json({error:{message:"fake-secret fake-refresh fake-access"}},{status});

function setup({env={},permission=true,contact=address,automatic=true,existing=false,token=tokenOk,send=sendOk}={}) {
  const state={dbCalls:[],requests:[],events:[],rows:[],updates:[]};
  if(existing)state.rows.push({id:88,status:"sending"});
  const db={from(table){
    state.dbCalls.push(table);
    return {
      select(){return this;},eq(){return this;},
      async maybeSingle(){
        if(table==="communication_settings")return {data:{auto_enabled:automatic}};
        if(table==="communication_preferences")return {data:{enabled:permission,recipient_address:address}};
        if(table==="owners")return {data:{email:contact}};
        throw new Error("Unexpected read");
      },
      insert(row){
        assert.equal(table,"communication_deliveries");
        state.events.push("reserve");
        if(state.rows.length)return {select(){return this;},async single(){return {error:{code:"23505"}}}};
        state.rows.push({...row,id:88});
        return {select(){return this;},async single(){return {data:{id:88}}}};
      },
      update(row){
        assert.equal(table,"communication_deliveries");
        return {async eq(key,id){
          assert.equal(id,88);
          state.events.push("record");
          state.updates.push(row);
          Object.assign(state.rows[0],row);
          return {error:null};
        }};
      },
    };
  }};
  const processEnv={...fakeEnv,...env};
  const module={exports:{}};
  const dependencies={"server-only":{},"@/lib/supabaseAdmin":{supabaseAdmin:db},"@/lib/communication-format":format};
  vm.runInNewContext(js,{module,exports:module.exports,require:name=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),
    process:{env:processEnv},Buffer,URLSearchParams,AbortSignal,console,
    fetch:async(url,options)=>{
      state.requests.push({url,options});
      if(url==="https://oauth2.googleapis.com/token"){
        state.events.push("refresh");
        return token(url,options);
      }
      if(url==="https://gmail.googleapis.com/gmail/v1/users/me/messages/send"){
        state.events.push("send");
        return send(url,options);
      }
      if(url==="https://api.resend.com/emails")return send(url,options);
      throw new Error("Unexpected request "+url);
    }
  });
  return {...module.exports,state,env:processEnv};
}
test("Gmail requires all private credentials, explicit selection and a valid sender; no fallback on incomplete Gmail",async()=>{
  const app=setup();
  assert.equal(app.communicationConfig().emailProvider,"gmail");
  assert.equal(app.communicationConfig().emailReady,true);
  assert.equal(app.communicationConfig().autoEmailAllowed,false);
  for(const key of ["GMAIL_CLIENT_ID","GMAIL_CLIENT_SECRET","GMAIL_REFRESH_TOKEN","GMAIL_SENDER_EMAIL"]){
    const missing=setup({env:{[key]:""}});
    assert.equal(missing.communicationConfig().emailReady,false);
    assert.equal((await missing.sendCommunication(draft)).status,"skipped");
    assert.equal(missing.state.requests.length,0);
    assert.equal(missing.state.dbCalls.length,0);
  }
  assert.equal(setup({env:{GMAIL_SENDER_EMAIL:"business@example.com\r\nBcc:attacker@example.com"}}).communicationConfig().emailReady,false);
  assert.equal(setup({env:{OWNER_EMAIL_PROVIDER:"typo"}}).communicationConfig().emailReady,false);
  assert.equal(setup({env:{OWNER_EMAIL_PROVIDER:""}}).communicationConfig().emailProvider,"resend");
  assert.ok(!JSON.stringify(app.communicationConfig()).includes("fake-"));
});
test("Gmail sends one UTF-8 MIME message with correct sender, recipient, subject and actual schedule",async()=>{
  const app=setup();
  const result=await app.sendCommunication(draft);
  assert.equal(result.status,"accepted");
  assert.deepEqual(app.state.events,["reserve","refresh","send","record"]);
  const [refresh,send]=app.state.requests;
  const params=new URLSearchParams(refresh.options.body);
  assert.equal(params.get("grant_type"),"refresh_token");
  assert.equal(params.get("refresh_token"),"fake-refresh");
  assert.equal(params.get("client_secret"),"fake-secret");
  assert.equal(params.get("client_id"),"fake-client");
  assert.equal(refresh.options.redirect,"error");
  assert.equal(send.options.headers.Authorization,"Bearer fake-access");
  assert.equal(send.options.redirect,"error");
  assert.equal(send.options.headers["Idempotency-Key"],undefined);
  const payload=JSON.parse(send.options.body);
  assert.deepEqual(Object.keys(payload),["raw"]);
  assert.match(payload.raw,/^[A-Za-z0-9_-]+$/);
  const mime=Buffer.from(payload.raw,"base64url").toString("utf8");
  const [headers,body]=mime.split("\r\n\r\n");
  assert.match(headers,/From: PureSpace Cleaning <business@example.com>/);
  assert.match(headers,/To: owner@example.com/);
  assert.match(headers,/Content-Type: text\/plain; charset="UTF-8"/);
  const encodedSubject=headers.match(/Subject: =\?UTF-8\?B\?(.+?)\?=/)[1];
  assert.equal(Buffer.from(encodedSubject,"base64").toString("utf8"),"PURESPACE | Cleaning reminder – "+date);
  assert.equal(Buffer.from(body,"base64").toString("utf8"),draft.message.replace(/\n/g,"\r\n"));
  assert.ok(!mime.includes("Private cleaner note"));
  assert.equal(app.state.updates[0].provider_id,"gmail-message-123");
  assert.equal(app.state.updates[0].error,null);
});
test("Recipient consent, current contact, automatic off switches, and MIME injection all block sends",async()=>{
  for(const opts of [{permission:false},{contact:"new@example.com"}]){
    const app=setup(opts);
    assert.equal((await app.sendCommunication(draft)).status,"skipped");
    assert.equal(app.state.requests.length,0);
    assert.equal(app.state.rows.length,0);
  }
  for(const app of [setup(),setup({env:{AUTO_OWNER_EMAIL_ENABLED:"true"},automatic:false})]){
    assert.equal((await app.sendCommunication(draft,true)).status,"skipped");
    assert.equal(app.state.requests.length,0);
  }
  for(const to of ["owner@example.com\nBcc:attacker@example.com","a@example.com,b@example.com","Name <a@example.com>","a..b@example.com"]){
    const app=setup();
    assert.equal((await app.sendCommunication({...draft,address:to})).status,"skipped");
    assert.equal(app.state.dbCalls.length,0);
    assert.equal(app.state.requests.length,0);
  }
  const app=setup();
  assert.equal((await app.sendCommunication({...draft,enabled:false})).status,"skipped");
  assert.equal(app.state.requests.length,0);
});
test("Concurrent attempts reserve before the provider; accepted and uncertain attempts cannot send twice",async()=>{
  const app=setup();
  const results=await Promise.all([app.sendCommunication(draft),app.sendCommunication(draft)]);
  assert.deepEqual(results.map(r=>r.status).sort(),["accepted","skipped"]);
  assert.equal(app.state.requests.length,2);
  const uncertain=setup({send:()=>{throw new Error("timeout");}});
  assert.equal((await uncertain.sendCommunication(draft)).status,"uncertain");
  assert.equal((await uncertain.sendCommunication(draft)).status,"skipped");
  assert.equal(uncertain.state.requests.length,2);
  const existing=setup({existing:true});
  assert.equal((await existing.sendCommunication(draft)).status,"skipped");
  assert.equal(existing.state.requests.length,0);
});
test("Refresh failures are pre-send and safe to diagnose without leaking credentials",async()=>{
  for(const token of [()=>fail(400),()=>fail(503),()=>{throw new Error("fake-secret");},()=>Response.json({}),()=>Response.json({access_token:"fake-access",scope:"openid"})]){
    const app=setup({token});
    const result=await app.sendCommunication(draft);
    assert.equal(result.status,"failed");
    assert.match(result.reason,/No email was sent/);
    assert.equal(app.state.requests.length,1);
    assert.equal(app.state.updates[0].provider_id,null);
    assert.ok(!JSON.stringify(app.state.updates).includes("fake-"));
  }
});
test("Gmail rejection is failed, ambiguous responses are uncertain, and no provider response leaks tokens",async()=>{
  for(const [send,expected] of [[()=>fail(403),"failed"],[()=>fail(429),"failed"],[()=>fail(500),"uncertain"],[()=>fail(408),"uncertain"],[()=>Response.json({}),"uncertain"],[()=>{throw new Error("fake-access");},"uncertain"]]){
    const app=setup({send});
    const result=await app.sendCommunication(draft);
    assert.equal(result.status,expected);
    assert.equal(app.state.updates[0].status,expected);
    assert.equal(app.state.requests.length,2);
    assert.ok(!JSON.stringify(result).includes("fake-"));
    assert.ok(!JSON.stringify(app.state.updates).includes("fake-"));
  }
});
test("Legacy Resend sends only when selected and retains its idempotency key",async()=>{
  const app=setup({env:{OWNER_EMAIL_PROVIDER:"resend"}});
  assert.equal(app.communicationConfig().emailReady,true);
  assert.equal((await app.sendCommunication(draft)).status,"accepted");
  assert.equal(app.state.requests.length,1);
  const [request]=app.state.requests;
  assert.equal(request.url,"https://api.resend.com/emails");
  assert.equal(request.options.headers["Idempotency-Key"],"purespace-owner-7-"+date);
});
