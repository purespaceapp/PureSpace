import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import vm from "node:vm";
import ts from "typescript";
import * as format from "../lib/communication-format.ts";

const require=createRequire(import.meta.url);
const compile=path=>ts.transpileModule(readFileSync(new URL(path,import.meta.url),"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText;
const js=compile("../lib/communications.ts");
const routeJs=compile("../app/api/communications/route.ts");
const scope="https://www.googleapis.com/auth/gmail.send";
const sender="business@example.com";
const today=format.torontoDate();
const okToken=()=>Response.json({access_token:"STUB_ACCESS",scope});
const okSend=()=>Response.json({id:"stub-gmail-message"});
const env={OWNER_EMAIL_PROVIDER:"gmail",GMAIL_CLIENT_ID:"STUB_ID",GMAIL_CLIENT_SECRET:"STUB_SECRET",GMAIL_REFRESH_TOKEN:"STUB_REFRESH",GMAIL_SENDER_EMAIL:sender,AUTO_OWNER_EMAIL_ENABLED:"false"};
function setup({overrides={},token=okToken,send=okSend,rows=[],statusReadFails=false}={}){
  const state={rows:structuredClone(rows),dbCalls:[],network:[],events:[]};
  let idSeq=100;
  const db={from(table){
    state.dbCalls.push(table);
    let action="read",values;
    const filters=[];
    const apply=row=>filters.every(f=>f(row));
    const exec=()=>{
      if(table!=="communication_deliveries"){
        assert.equal(action,"read","No test can write to business tables");
        return {data:[],error:null};
      }
      if(action==="insert"){
        state.events.push("reserve");
        if(state.rows.some(r=>r.channel===values.channel&&r.recipient_id===values.recipient_id&&r.cleaning_date===values.cleaning_date))return {data:null,error:{code:"23505"}};
        const row={...values,id:++idSeq,updated_at:new Date().toISOString()};
        state.rows.push(row);
        return {data:{id:row.id},error:null};
      }
      if(action==="update"){
        state.events.push(values.status==="sending"?"reclaim":"record");
        const selected=state.rows.filter(apply);
        for(const row of selected)Object.assign(row,values);
        return {data:selected[0]?{id:selected[0].id}:null,error:null};
      }
      if(statusReadFails&&filters.length>=3)return {data:null,error:{message:"stub read failure"}};
      return {data:state.rows.filter(apply),error:null};
    };
    const builder={
      select(){return this;},order(){return this;},
      eq(key,value){filters.push(r=>r[key]===value);return this;},
      lt(key,value){filters.push(r=>r[key]<value);return this;},
      insert(row){action="insert";values=row;return this;},
      update(row){action="update";values=row;return this;},
      async single(){return exec();},
      async maybeSingle(){const result=exec();return {...result,data:Array.isArray(result.data)?result.data[0]??null:result.data};},
      then(resolve,reject){return Promise.resolve().then(exec).then(resolve,reject);},
    };
    return builder;
  }};
  const module={exports:{}};
  const deps={"server-only":{},"@/lib/supabaseAdmin":{supabaseAdmin:db},"@/lib/communication-format":format};
  vm.runInNewContext(js,{module,exports:module.exports,require:name=>Object.hasOwn(deps,name)?deps[name]:require(name),
    process:{env:{...env,...overrides}},Buffer,URLSearchParams,AbortSignal,console,
    fetch:async(url,options)=>{
      state.network.push({url,options});
      if(url==="https://oauth2.googleapis.com/token"){state.events.push("refresh");return token();}
      assert.equal(url,"https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
      state.events.push("send");
      return send();
    }
  });
  return {...module.exports,state};
}
const existingRow=(status,updated_at=new Date(Date.now()-120_000).toISOString())=>({
  id:1,channel:"email",recipient_id:0,cleaning_date:today,recipient_address:sender,schedule_ids:[],message:"Test",status,updated_at,error:status==="failed"?"No email was sent.":null
});

test("Internal test is fixed to the business Gmail, today in Toronto, and has no schedule or customer",async()=>{
  const app=setup();
  const result=await app.sendGmailTest(sender,true);
  assert.equal(result.status,"accepted");
  assert.deepEqual(app.state.events,["reserve","refresh","send","record"]);
  assert.ok(app.state.dbCalls.every(t=>t==="communication_deliveries"));
  const row=app.state.rows[0];
  assert.equal(row.recipient_id,0);
  assert.equal(row.cleaning_date,today);
  assert.equal(row.recipient_address,sender);
  assert.equal(row.schedule_ids.length,0);
  assert.equal(row.provider_id,"stub-gmail-message");
  const raw=JSON.parse(app.state.network[1].options.body).raw;
  const mime=Buffer.from(raw,"base64url").toString();
  assert.match(mime,/From: PureSpace Cleaning <business@example.com>/);
  assert.match(mime,/To: business@example.com/);
  const subject=mime.match(/Subject: =\?UTF-8\?B\?(.+?)\?=/)[1];
  assert.equal(Buffer.from(subject,"base64").toString(),"PURESPACE | Gmail connection test");
  const text=Buffer.from(mime.split("\r\n\r\n")[1],"base64").toString();
  assert.match(text,/No customer reminder or cleaning was created/);
  assert.ok(!text.includes("STUB"));
  assert.equal(app.communicationConfig().autoEmailAllowed,false);
});
test("Mismatched recipient, missing confirmation and disabled Gmail cannot reserve or send",async()=>{
  for(const [app,address,confirmed] of [
    [setup(),"owner@example.com",true],[setup(),sender,false],[setup({overrides:{OWNER_EMAIL_PROVIDER:"resend"}}),sender,true],[setup({overrides:{GMAIL_REFRESH_TOKEN:""}}),sender,true],
  ]){
    assert.equal((await app.sendGmailTest(address,confirmed)).status,"skipped");
    assert.equal(app.state.dbCalls.length,0);
    assert.equal(app.state.network.length,0);
  }
});
test("Concurrent internal tests reserve exactly once; accepted, sending and uncertain tests cannot retry",async()=>{
  const app=setup();
  const results=await Promise.all([app.sendGmailTest(sender,true),app.sendGmailTest(sender,true)]);
  assert.deepEqual(results.map(r=>r.status).sort(),["accepted","skipped"]);
  assert.equal(app.state.network.length,2);
  for(const status of ["accepted","sending","uncertain"]){
    const blocked=setup({rows:[existingRow(status)]});
    assert.equal((await blocked.sendGmailTest(sender,true,true)).status,"skipped");
    assert.equal(blocked.state.network.length,0);
  }
});
test("Only a confirmed failed test after cooldown can be atomically reclaimed",async()=>{
  const early=setup({rows:[existingRow("failed",new Date().toISOString())]});
  assert.equal((await early.sendGmailTest(sender,true,true)).status,"skipped");
  assert.equal(early.state.network.length,0);
  const app=setup({rows:[existingRow("failed")]});
  assert.equal((await app.sendGmailTest(sender,true,false)).status,"skipped");
  const results=await Promise.all([app.sendGmailTest(sender,true,true),app.sendGmailTest(sender,true,true)]);
  assert.deepEqual(results.map(r=>r.status).sort(),["accepted","skipped"]);
  assert.equal(app.state.rows.length,1);
  assert.equal(app.state.network.length,2);
});
test("Test overview is separate from owner delivery history and uses today's date regardless of selection",async()=>{
  const app=setup({rows:[existingRow("accepted"),{...existingRow("accepted"),id:2,recipient_id:7,recipient_address:"owner@example.com"}]});
  const overview=await app.communicationOverview(today);
  assert.equal(overview.gmailTest.status,"accepted");
  assert.equal(overview.gmailTest.address,sender);
  assert.equal(overview.deliveries.length,1);
  assert.equal(overview.deliveries[0].recipient_id,7);
  const other=await app.communicationOverview("2027-01-10");
  assert.equal(other.gmailTest.date,today);
  assert.equal(other.gmailTest.status,"accepted");
  const error=await setup({statusReadFails:true}).communicationOverview(today);
  assert.equal(error.gmailTest.status,"unavailable");
  assert.equal(error.config.emailReady,true);
});
test("Uncertain send cannot be repeated; authorization failures are recorded without secrets",async()=>{
  const uncertain=setup({send:()=>{throw new Error("STUB_ACCESS");}});
  assert.equal((await uncertain.sendGmailTest(sender,true)).status,"uncertain");
  assert.equal((await uncertain.sendGmailTest(sender,true,true)).status,"skipped");
  assert.equal(uncertain.state.network.length,2);
  const failed=setup({token:()=>Response.json({error:"STUB_SECRET"},{status:401})});
  assert.equal((await failed.sendGmailTest(sender,true)).status,"failed");
  assert.equal(failed.state.network.length,1);
  assert.ok(!JSON.stringify(failed.state.rows).includes("STUB_SECRET"));
});

function route(app,authorized=true){
  const module={exports:{}};
  const deps={
    "next/server":{NextResponse:{json:(body,options={})=>Response.json(body,options)}},
    "@/lib/auth/authorization":{requireOfficeSession:async()=>authorized?{role:"office"}:null},
    "@/lib/communications":app,
    "@/lib/supabaseAdmin":{supabaseAdmin:{from(){throw new Error("Unexpected route DB write");}}},
    "@/lib/communication-format":format,
  };
  vm.runInNewContext(routeJs,{module,exports:module.exports,require:name=>Object.hasOwn(deps,name)?deps[name]:require(name),URL,Date,console});
  return module.exports.POST;
}
const request=(payload,headers={})=>new Request("https://purespace.example/api/communications",{
  method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(payload),
});
test("Test API is office-only, rejects cross-origin requests and cannot be redirected to a customer or arbitrary date",async()=>{
  const app=setup();
  const payload={action:"test-email",recipientAddress:sender,confirmed:true,recipientId:7,date:"2030-01-01",message:"Injected content",address:"owner@example.com"};
  assert.equal((await route(app,false)(request(payload))).status,401);
  assert.equal((await route(app)(request(payload,{origin:"https://other.example"}))).status,403);
  assert.equal((await route(app)(request(payload,{"sec-fetch-site":"cross-site"}))).status,403);
  assert.equal((await route(app)(request(payload,{"Content-Type":"text/plain"}))).status,403);
  assert.equal((await route(app)(request({...payload,confirmed:false}))).status,400);
  const mismatched=await route(app)(request({...payload,recipientAddress:"owner@example.com"}));
  assert.equal((await mismatched.json()).data.status,"skipped");
  assert.equal(app.state.network.length,0);
  const response=await route(app)(request(payload,{origin:"https://purespace.example"}));
  assert.equal((await response.json()).data.status,"accepted");
  assert.equal(app.state.rows[0].recipient_address,sender);
  assert.equal(app.state.rows[0].cleaning_date,today);
  assert.ok(!app.state.rows[0].message.includes("Injected content"));
});
