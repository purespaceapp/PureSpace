import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import vm from "node:vm";
import ts from "typescript";
import * as format from "../lib/home-inventory-format.ts";
import * as communication from "../lib/communication-format.ts";
const require=createRequire(import.meta.url);

function load(relative,dependencies={}){
  const module={exports:{}};
  const js=ts.transpileModule(readFileSync(new URL(relative,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(js,{module,exports:module.exports,require:name=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),console,Buffer,File,URL,Request,Response,Map,Set});
  return module.exports;
}
const plate={category:"Kitchen",name:"Dinner plates",quantity:8,expected:8,condition:"Good",notes:""};
const missing={...plate,name:"Mugs",quantity:0,expected:6,condition:"Missing"};
const unchecked={...plate,name:"Bowls",quantity:null,expected:null,condition:"Not checked"};
const report={id:12,property_id:5,employee_id:3,schedule_id:1,property_name:"Sample Condo",employee_name:"Example Cleaner",inspection_date:"2026-12-23",created_at:"2026-12-23",has_photo:false,items:[plate,missing],notes:""};
test("area templates are separate and optional room name is preserved",()=>{
  const bedroom=format.initialAreaItems("Bedroom","Bedroom 2");
  assert.ok(bedroom.every(i=>i.category==="Bedroom — Bedroom 2"));
  assert.ok(bedroom.some(i=>i.name==="Pillows"));
  assert.ok(!bedroom.some(i=>i.name==="Dinner plates"));
  assert.ok(format.initialAreaItems("Living room").some(i=>i.name==="TV remote"));
  assert.throws(()=>format.areaLabel("Kitchen","a".repeat(41)));
});
test("only selected area can be saved; no unchecked items or invented counts",()=>{
  assert.deepEqual(format.countItemsForSave([plate,missing,unchecked]),[plate,missing]);
  assert.deepEqual(format.validateAreaInspection([plate,missing],"Kitchen",""),[plate,missing]);
  assert.throws(()=>format.validateAreaInspection([plate,{...missing,category:"Bedroom"}],"Kitchen",""),/selected area/);
  assert.throws(()=>format.validateAreaInspection([plate],"Bedroom","Bedroom 2"));
  assert.throws(()=>format.validateAreaInspection([unchecked],"Kitchen",""));
  assert.throws(()=>format.validateAreaInspection([plate],null,""));
  assert.equal(format.validateAreaInspection([{...plate,category:"Bedroom — Room 2"}],"Bedroom","Room 2")[0].category,"Bedroom — Room 2");
});
test("history labels an older report correctly, never changes existing items",()=>{
  const old=[plate,{...plate,category:"Bedrooms & linen",name:"Pillows"}];
  assert.equal(format.reportAreaTitle(old),"Multiple areas");
  assert.deepEqual(format.reportAreas(old),["Kitchen","Bedrooms & linen"]);
  assert.deepEqual(format.reportCounts([plate,missing,unchecked]),{checked:2,issues:1});
});
test("report layout retains every row and long notes; ordinary area fits one image",()=>{
  const {layoutHomeReport}=load("../lib/home-inventory-export.ts",{"./home-inventory-format":format});
  const measure=(s,font)=>s.length*(font.includes("29px")?15:font.includes("23px")?12:10);
  const ordinary={...report,items:format.initialAreaItems("Kitchen").map(i=>({...i,quantity:6,condition:"Good"}))};
  const simple=layoutHomeReport(ordinary,measure);
  assert.equal(simple.pages.length,1);
  assert.equal(simple.pages[0].blocks.filter(b=>b.kind==="item").length,14);
  const rows=Array.from({length:100},(_,i)=>({...plate,name:"Item "+i+" "+ "x".repeat(89),notes:"long note ".repeat(29)}));
  const large=layoutHomeReport({...report,items:rows,notes:"abc ".repeat(500).trim()},measure);
  assert.ok(large.pages.length>1);
  assert.ok(large.pages.every(p=>p.height<=2150));
  const actual=large.pages.flatMap(p=>p.blocks).filter(b=>b.kind==="item").map(b=>b.item.name);
  assert.equal(actual.length,100);
  assert.equal(JSON.stringify(actual),JSON.stringify(rows.map(i=>i.name)));
  const text=large.pages.flatMap(p=>p.blocks).filter(b=>b.kind==="note").flatMap(b=>b.lines).join(" ");
  assert.equal(text,"abc ".repeat(500).trim());
});
test("API rejects mixed areas before writes; valid area saves and retries without duplicate",async()=>{
  let dbCalls=0,insertions=0,stored=null,employeeId=3;
  const db={from(table){
    dbCalls++;
    const builder={
      select(){return this;},eq(){return this;},in(){return this;},order(){return this;},
      async maybeSingle(){return {data:stored,error:null};},
      insert(row){insertions++;stored={...row,id:99,created_at:"2026-12-23T18:30:00Z"};return this;},
      async single(){return {data:table==="properties"?{name:"Sample Condo"}:table==="employees"?{name:"Example Cleaner"}:stored,error:null};},
      then(resolve){resolve({data:table==="schedule"?[{id:1,property_id:5,employee_id:3,cleaning_date:"2026-12-23",status:"Scheduled"}]:[],error:null});}
    };
    return builder;
  }};
  const {POST}=load("../app/api/home-inventory/route.ts",{"@/lib/auth/authorization":{requireOfficeSession:async()=>null,requireCleanerSession:async()=>({employeeId})},"@/lib/supabaseAdmin":{supabaseAdmin:db},"@/lib/communication-format":communication,"@/lib/home-inventory-format":format});
  function send(items,area="Kitchen",room=""){
    const form=new FormData();
    form.set("scheduleId","1");form.set("submissionId","00000000-0000-4000-8000-000000000001");form.set("area",area);form.set("room",room);form.set("items",JSON.stringify(items));form.set("notes","Test");
    return POST(new Request("http://localhost/api/home-inventory",{method:"POST",body:form}));
  }
  assert.equal((await send([plate,{...missing,category:"Bedroom"}])).status,400);
  assert.equal(dbCalls,0);
  const first=await send([plate,missing]);
  assert.equal(first.status,200);
  const saved=(await first.json()).data;
  assert.equal(saved.id,99);assert.equal(saved.property_name,"Sample Condo");assert.equal(saved.employee_name,"Example Cleaner");assert.equal(saved.items.length,2);assert.equal(saved.has_photo,false);
  assert.equal(insertions,1);
  const retry=await send([plate,missing]);assert.equal(retry.status,200);
  assert.equal((await retry.json()).data.id,99);assert.equal(insertions,1);
  employeeId=7;
  assert.equal((await send([plate,missing])).status,409);
  assert.equal(insertions,1);
});
