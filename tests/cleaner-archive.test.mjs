import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";
import { isActiveCleaner, unavailableCleanerIds, retainsCompletedHistory } from "../lib/employee-status.ts";

test("archive status does not change legacy null-status staff", () => {
  const employees = [{id: 1, status: "Active"}, {id: 2, status: "Inactive"}, {id: 3, status: null}];
  assert.deepEqual(employees.filter(isActiveCleaner).map(e => e.id), [1,3]);
  assert.deepEqual(unavailableCleanerIds([1,2,3,4,2,0], employees), [2,4,0]);
});
test("original archived cleaner may retain an unchanged completed cleaning only", () => {
  const previous = {status: "Completed", cleaning_date: "2026-10-02", property_id: 8};
  assert.equal(retainsCompletedHistory(previous, {}), true);
  assert.equal(retainsCompletedHistory(previous, {...previous, property_id: "8"}), true);
  assert.equal(retainsCompletedHistory(previous, {status: "Scheduled"}), false);
  assert.equal(retainsCompletedHistory(previous, {cleaning_date: "2026-10-03"}), false);
  assert.equal(retainsCompletedHistory(previous, {property_id: 9}), false);
  assert.equal(retainsCompletedHistory({...previous,status:"Scheduled"}, {}), false);
});

// Execute the actual API with a mock database and fake authenticated sessions.
const require = createRequire(import.meta.url);
function loadTs(relative, dependencies) {
  const source = readFileSync(new URL(relative, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {module: ts.ModuleKind.CommonJS,target: ts.ScriptTarget.ES2020}
  });
  const module = { exports: {} };
  const customRequire = name => Object.hasOwn(dependencies, name) ? dependencies[name] : require(name);
  vm.runInNewContext(outputText, {module, exports:module.exports, require:customRequire, console, process});
  return module.exports;
}
const NextResponse = {json: (data, options) => ({data, status: options?.status ?? 200})};
const employeeStatus = {isActiveCleaner, unavailableCleanerIds, retainsCompletedHistory};
const request = body => ({json:async()=>body});
function createEmployeeApi(isOffice=true) {
  const employees = [
    { id: 1, name: "Active test", status: "Active", pin:"1234"},
    { id: 2, name: "Archived test", status: "Inactive", pin:"1234"},
  ];
  const mutations = [];
  const supabaseAdmin = {
    from(table) {
      assert.equal(table, "employees");
      let id, update;
      const query = {
        select: () => query,
        order: async () => ({data:employees,error:null}),
        eq: (_,value) => { id = value; return query; },
        update: values => { mutations.push(values); update = values; return query; },
        delete: () => { throw new Error("Deletion is forbidden"); },
        maybeSingle: async () => {
          const row = employees.find(e => e.id === id);
          if (row && update) Object.assign(row,update);
          return {data:row??null,error:null};
        },
      };
      return query;
    },
  };
  const api=loadTs("../app/api/employees/route.ts",{
    "next/server":{NextResponse}, "next/headers":{cookies:async()=>({set(){}})},
    "@/lib/supabaseAdmin":{supabaseAdmin},
    "@/lib/auth/session":{createSessionToken:()=>"token",sessionCookie:{name:"session"}},
    "@/lib/auth/authorization":{requireOfficeSession:async()=>isOffice?{}:null},
    "@/lib/employee-status":employeeStatus,
  });
  return {api,employees,mutations};
}
test("public cleaner list excludes inactive employees and does not expose PIN", async () => {
  const {api}=createEmployeeApi();
  const result=await api.POST(request({action:"cleaner-list"}));
  assert.equal(result.status,200);
  assert.equal(JSON.stringify(result.data.data),JSON.stringify([{id:1,name:"Active test"}]));
});
test("archive preserves employee ID and replaces the old delete action", async () => {
  const {api,employees,mutations}=createEmployeeApi();
  for(const action of ["archive","delete"]){
    const result=await api.POST(request({action,id:1}));
    assert.equal(result.status,200);
    assert.equal(employees[0].status,"Inactive");
    assert.equal(employees[0].id,1);
    assert.equal(employees.length,2);
  }
  assert.equal(JSON.stringify(mutations),JSON.stringify([{status:"Inactive"},{status:"Inactive"}]));
  const login=await api.POST(request({action:"cleaner-login",employeeId:1,pin:"1234"}));
  assert.equal(login.status,401);
});
test("archiving is office-only and missing IDs do not report success", async () => {
  const unauthorized=createEmployeeApi(false);
  assert.equal((await unauthorized.api.POST(request({action:"archive",id:1}))).status,401);
  assert.equal(unauthorized.mutations.length,0);
  const {api}=createEmployeeApi();
  assert.equal((await api.POST(request({action:"archive",id:999}))).status,404);
});
test("server assignment guard rejects archived and missing cleaners", async () => {
  const supabaseAdmin={from:()=>({select:()=>({in:async()=>({data:[{id:1,status:"Active"},{id:2,status:"Inactive"}],error:null})})})};
  const {requireAssignableCleaners,CleanerUnavailableError}=loadTs("../lib/active-cleaners-server.ts",{
    "server-only":{}, "@/lib/supabaseAdmin":{supabaseAdmin}, "@/lib/employee-status":employeeStatus
  });
  await requireAssignableCleaners([1]);
  await assert.rejects(()=>requireAssignableCleaners([2]),CleanerUnavailableError);
  await assert.rejects(()=>requireAssignableCleaners([3]),CleanerUnavailableError);
  await assert.rejects(()=>requireAssignableCleaners([0]),CleanerUnavailableError);
});
test("schedule API rejects an archived primary cleaner before writing a flat-rate job or bulk reassignment", async () => {
  class CleanerUnavailableError extends Error {}
  let writes = 0;
  const scheduleApi = loadTs("../app/api/schedule/route.ts", {
    "next/server": { NextResponse },
    "@/lib/supabaseAdmin": { supabaseAdmin: {from() { writes++; throw new Error("Unexpected database operation"); }} },
    "@/lib/auth/authorization": {requireOfficeOrTeamSession:async()=>({}),requireOwnerSession:async()=>null,requireCleanerSession:async()=>null},
    "@/lib/employee-status": employeeStatus,
    "@/lib/active-cleaners-server": {
      CleanerUnavailableError,
      requireAssignableCleaners:async(ids)=>{ if(ids.includes(2)) throw new CleanerUnavailableError("Archived cleaner"); }
    }
  });
  for(const body of [
    {action:"create",schedule:{employee_id:2},assignments:[]},
    {action:"create",schedule:{employee_id:1},assignments:[{employee_id:2,hours_worked:2,hourly_pay_rate:20}]},
    {action:"reassign",ids:[10],employeeId:2},
  ]) {
    const result = await scheduleApi.POST(request(body));
    assert.equal(result.status,409);
    assert.equal(result.data.error,"Archived cleaner");
  }
  assert.equal(writes,0);
});
