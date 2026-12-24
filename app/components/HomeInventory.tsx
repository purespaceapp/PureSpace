"use client";
import {useEffect,useState,useCallback,useRef} from "react";
import Link from "next/link";
import {ArrowLeft, Bath, BedDouble, Camera, CheckCircle2, ClipboardList, CookingPot, FileText, Plus, RefreshCw, Sofa, WashingMachine, Utensils, Package} from "lucide-react";
import {homeCategories,conditions,areaLabel,initialAreaItems,countItemsForSave,reportAreaTitle,reportCounts,validateAreaInspection,type HomeArea,type HomeItem,type Condition,type HomeReport} from "@/lib/home-inventory-format";
import HomeInventoryShare from "./reports/HomeInventoryShare";

type Property={id:number;name:string;address?:string};
type Job={id:number;property_id:number;cleaning_date:string};
type Data={role:"office"|"cleaner";properties:Property[];jobs:Job[];reports:HomeReport[]};
const field="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-800 sm:text-sm";
const button="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-[#1F4E79] hover:bg-slate-50 disabled:opacity-50";
const areaOptions=[{area:"Kitchen",icon:CookingPot,description:"Dishes, glassware & cookware"},{area:"Bedroom",icon:BedDouble,description:"Bedding & room items"},{area:"Living room",icon:Sofa,description:"Furniture & equipment"},{area:"Bathroom",icon:Bath,description:"Towels & accessories"},{area:"Dining room",icon:Utensils,description:"Tableware & furnishings"},{area:"Laundry & utility",icon:WashingMachine,description:"Equipment & laundry items"},{area:"Other",icon:Package,description:"Additional household items"}] as const;
async function request(payload:Record<string,unknown>|FormData) {
  const response=await fetch("/api/home-inventory",{method:"POST",...(payload instanceof FormData?{body:payload}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}),cache:"no-store"});
  const body=await response.json();
  if(!response.ok||!body.success)throw new Error(body.error||"Inventory request failed.");
  return body.data;
}
export default function HomeInventory({office=false}:{office?:boolean}) {
  const [data,setData]=useState<Data|null>(null);
  const [jobId,setJobId]=useState("");
  const [filter,setFilter]=useState("");
  const [area,setArea]=useState<HomeArea|"">("");
  const [room,setRoom]=useState("");
  const [items,setItems]=useState<HomeItem[]>([]);
  const [notes,setNotes]=useState("");
  const [photo,setPhoto]=useState<File|null>(null);
  const [photoKey,setPhotoKey]=useState(0);
  const [customName,setCustomName]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [submissionId,setSubmissionId]=useState("");
  const [image,setImage]=useState<{url:string;id:number}|null>(null);
  const [selectedReport,setSelectedReport]=useState<HomeReport|null>(null);
  const exportRef=useRef<HTMLDivElement>(null);
  const submitting=useRef(false);
  const refresh=useCallback(async()=>{
    setBusy(true);setError("");
    try{setData(await request({action:"list",propertyId:filter||undefined}));}
    catch(e){setError(e instanceof Error?e.message:"Unable to load inventory.");}
    finally{setBusy(false);}
  },[filter]);
  useEffect(()=>{void refresh();},[refresh]);
  useEffect(()=>{if(selectedReport)exportRef.current?.scrollIntoView({behavior:"smooth",block:"start"});},[selectedReport]);
  function setItem(index:number,patch:Partial<HomeItem>){setItems(old=>old.map((item,i)=>i===index?{...item,...patch}:item));}
  function resetForm(next:HomeArea|""){
    setArea(next);setRoom("");setItems(next?initialAreaItems(next):[]);setNotes("");setPhoto(null);setPhotoKey(k=>k+1);setSubmissionId("");setCustomName("");
  }
  const hasDraft=()=>!!(room.trim()||notes.trim()||photo||customName.trim()||submissionId||items.some(i=>i.condition!=="Not checked"||i.expected!==null||i.notes||i.quantity!==null)||area&&items.length!==homeCategories[area].length);
  function confirmChange(){return !hasDraft()||confirm("Discard this area's unsaved draft? If a save was interrupted, check inspection history first.");}
  const counts=reportCounts(items);
  async function submit(event:React.FormEvent){
    event.preventDefault();if(submitting.current)return;
    setError("");setNotice("");
    if(!jobId||!area){setError("Select an assigned cleaning and inventory area.");return;}
    let checked:HomeItem[];
    try{
      const label=areaLabel(area,room);
      checked=validateAreaInspection(countItemsForSave(items.map(i=>({...i,category:label}))),area,room);
    }catch(e){setError(e instanceof Error?e.message:"Check the inventory.");return;}
    if(photo&&photo.size>2097152){setError("Photo must be 2 MB or smaller.");return;}
    submitting.current=true;setBusy(true);
    const id=submissionId||crypto.randomUUID();setSubmissionId(id);
    try{
      const form=new FormData();
      form.set("scheduleId",jobId);form.set("area",area);form.set("room",room);form.set("submissionId",id);form.set("items",JSON.stringify(checked));form.set("notes",notes);
      if(photo)form.set("photo",photo);
      const report:HomeReport=await request(form);
      if(!Array.isArray(report.items))throw new Error("The inspection may have saved. Refresh history and reload before sharing.");
      setData(old=>old?{...old,reports:[report,...old.reports.filter(r=>r.id!==report.id)].slice(0,100)}:old);
      resetForm("");setNotice("Area inventory saved. Share the report or select another area below.");
      setSelectedReport(report);
    }catch(e){setError(e instanceof Error?e.message:"Unable to save.");}
    finally{submitting.current=false;setBusy(false);}
  }
  const showReport=(report:HomeReport)=>{setSelectedReport(report);};
  return <main className="mx-auto min-h-screen max-w-5xl space-y-6 bg-[#F4F8FC] p-4 pb-12 sm:p-8">
    {!office&&<div className="flex flex-wrap gap-2"><Link href="/cleaner-home" className={button}><ArrowLeft className="mr-1 inline h-4 w-4"/>Cleaner home</Link><Link href="/cleaner/inventory" className={button}>Supplies inventory</Link></div>}
    <header className="rounded-[28px] bg-gradient-to-br from-[#142746] to-[#20567e] p-6 text-white"><ClipboardList className="mb-3 h-8 w-8"/><h1 className="text-3xl font-black">Home Inventory</h1><p className="mt-2 text-sm text-blue-100">{office?"Review and export household inventory reports by area.":"Choose an area, count household items, and share a report."}</p></header>
    {error&&<div role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-800">{error}</div>}
    {notice&&<div role="status" className="rounded-xl bg-green-50 p-4 text-sm font-semibold text-green-800"><CheckCircle2 className="mr-1 inline h-4 w-4"/>{notice}</div>}
    {!data&&busy&&<p className="rounded-xl bg-white p-4 text-sm text-slate-600">Loading inventory…</p>}
    {selectedReport&&<div ref={exportRef} className="scroll-mt-4"><HomeInventoryShare key={selectedReport.id} report={selectedReport} onClose={()=>setSelectedReport(null)}/></div>}
    {!office&&data?.role==="cleaner"&&<form onSubmit={submit} className="space-y-5">
      <section className="rounded-3xl border border-slate-200 bg-white p-5">
        <label className="block text-sm font-bold text-slate-700">Today's assigned cleaning
          <select className={field+" mt-2"} value={jobId} required disabled={busy} onChange={e=>{if(!confirmChange())return;setJobId(e.target.value);resetForm("");}}>
            <option value="">Select property</option>{data.jobs.map(j=><option key={j.id} value={j.id}>{data.properties.find(p=>Number(p.id)===Number(j.property_id))?.name||`Property #${j.property_id}`} — Cleaning #{j.id}</option>)}
          </select>
        </label>
        {!data.jobs.length&&<p className="mt-3 text-sm text-slate-500">You have no eligible cleaning assignments today (Toronto time).</p>}
      </section>
      {!!jobId&&<fieldset disabled={busy} className="space-y-5">
        <section className="rounded-3xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-black text-[#1F4E79]">Choose an area</h2><p className="mt-1 text-sm text-slate-500">Complete only the area you are inspecting. Save other areas separately.</p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {areaOptions.map(({area:option,icon:Icon,description})=><button key={option} type="button" aria-pressed={area===option} onClick={()=>{if(option===area||!confirmChange())return;resetForm(option);setError("");}} className={`min-h-28 rounded-2xl border p-3 text-left transition ${area===option?"border-[#16867d] bg-emerald-50 ring-1 ring-[#16867d]":"border-slate-200 bg-white hover:bg-slate-50"}`}>
              <span className={`mb-2 inline-flex rounded-xl p-2 ${area===option?"bg-emerald-100 text-emerald-800":"bg-blue-50 text-[#1F4E79]"}`}><Icon className="h-5 w-5"/></span><span className="block text-sm font-bold text-slate-800">{option}</span><span className="mt-1 block text-xs text-slate-500">{description}</span>
            </button>)}
          </div>
        </section>
        {area&&<>
          <section className="rounded-3xl border border-slate-200 bg-white p-5">
            <label className="block text-sm font-semibold">Specific room (optional)<input className={field+" mt-2"} value={room} maxLength={40} placeholder={area==="Bedroom"?"e.g. Bedroom 1, Primary bedroom":"e.g. Basement, Main floor"} onChange={e=>setRoom(e.target.value)}/></label>
            <p className="mt-2 text-xs text-slate-500">Use a room name when the property has more than one of the same area.</p>
          </section>
          <section className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-black text-[#1F4E79]">{area}</h2><span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">{counts.checked} checked · {counts.issues} issues</span></div>
            <p className="text-xs text-slate-500">Enter the quantity you actually found. Leave unchecked items blank.</p>
            <div className="mt-2 divide-y divide-slate-100">{items.map((item,index)=><div key={item.name} className="space-y-2 py-4"><div className="flex items-center justify-between gap-3"><strong className="text-slate-800">{item.name}</strong><span className="text-xs text-slate-500">{item.condition==="Not checked"?"Not checked":""}</span></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <label className="text-xs font-semibold text-slate-600">Observed count<input className={field+" mt-1"} type="number" inputMode="numeric" min="0" max="9999" step="1" value={item.quantity??""} placeholder="—" onChange={e=>{const quantity=e.target.value===""?null:Number(e.target.value);setItem(index,{quantity,condition:quantity===null?"Not checked":quantity===0?"Missing":item.condition==="Damaged"?"Damaged":item.expected!==null&&quantity<item.expected?"Missing":"Good"});}}/></label>
              <label className="text-xs font-semibold text-slate-600">Expected (optional)<input className={field+" mt-1"} type="number" inputMode="numeric" min="0" max="9999" step="1" value={item.expected??""} placeholder="—" onChange={e=>{const expected=e.target.value===""?null:Number(e.target.value);setItem(index,{expected,...(item.quantity!==null&&item.quantity>0&&item.condition==="Good"&&expected!==null&&expected>item.quantity?{condition:"Missing"}:{})});}}/></label>
              <label className="col-span-2 text-xs font-semibold text-slate-600 sm:col-span-1">Condition<select className={field+" mt-1"} value={item.condition} onChange={e=>{const condition=e.target.value as Condition;setItem(index,{condition,...(condition==="Not checked"?{quantity:null}:{})});}}>{conditions.map(c=><option key={c}>{c}</option>)}</select></label>
            </div><input aria-label={item.name+" notes"} className={field} maxLength={300} placeholder="Item notes (optional)" value={item.notes} onChange={e=>setItem(index,{notes:e.target.value})}/></div>)}</div>
            <div className="mt-4 border-t border-slate-100 pt-4"><label className="text-sm font-bold text-[#1F4E79]">Add an item to this area</label><div className="mt-2 flex gap-2"><input className={field+" min-w-0 flex-1"} value={customName} maxLength={100} placeholder="Item name" onChange={e=>setCustomName(e.target.value)}/><button type="button" className={button} onClick={()=>{const name=customName.trim();if(!name)return;if(items.some(i=>i.name.toLowerCase()===name.toLowerCase())){setError("Item already exists.");return;}if(items.length>=100){setError("Maximum 100 items.");return;}setItems(old=>[...old,{category:area,name,condition:"Not checked",quantity:null,expected:null,notes:""}]);setCustomName("");setError("");}}><Plus className="inline h-4 w-4"/> Add</button></div></div>
          </section>
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5">
            <label className="block text-sm font-semibold">Area inspection notes<textarea className={field+" mt-2"} rows={4} maxLength={2000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Missing / damaged items or other observations"/></label>
            <label className="block text-sm font-semibold"><Camera className="mr-1 inline h-4 w-4"/>Photo (optional, JPEG/PNG/WEBP, max 2 MB)<input key={photoKey} type="file" accept="image/jpeg,image/png,image/webp" className={field+" mt-2"} onChange={e=>setPhoto(e.target.files?.[0]??null)}/></label>
            <p className="text-xs text-slate-500">Uninspected items are not marked missing. This saves only {area.toLowerCase()}; a shareable report is generated after saving.</p>
            <button className="w-full rounded-xl bg-[#187b73] px-5 py-3 font-bold text-white disabled:opacity-50" type="submit">{busy?"Saving…":"Save area & generate report"}</button>
            <button className={button+" w-full"} type="button" onClick={()=>{if(confirmChange()){resetForm(area);setError("");}}}>Clear area draft</button>
          </section>
        </>}
      </fieldset>}
    </form>}
    <section className="rounded-3xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black text-[#1F4E79]">{office?"Inspection history":"My inspection history"}</h2><button disabled={busy} className={button} onClick={()=>void refresh()}><RefreshCw className="mr-1 inline h-4 w-4"/>Refresh</button></div>
      {office&&<select className={field+" mt-4"} value={filter} disabled={busy} onChange={e=>setFilter(e.target.value)}><option value="">All properties</option>{data?.properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      {data?.reports.length===0&&<p className="mt-5 text-sm text-slate-500">No inspections saved yet.</p>}
      {data?.reports.map(report=><details key={report.id} className="mt-3 rounded-2xl border border-slate-200 p-4"><summary className="cursor-pointer"><strong className="text-[#1F4E79]">{report.property_name||`Property #${report.property_id}`}</strong><span className="ml-2 rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800">{reportAreaTitle(report.items)}</span><span className="mt-1 block text-xs text-slate-500">{report.inspection_date} · {report.employee_name||`Cleaner #${report.employee_id}`} · {reportCounts(report.items).checked} checked · {reportCounts(report.items).issues} issues</span></summary>
        <div className="mt-4 divide-y divide-slate-100">{report.items.map((i,index)=><div key={index} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><div><strong>{i.name}</strong><p className="text-xs text-slate-500">{i.category}{i.notes?" · "+i.notes:""}</p></div><span className={i.condition==="Good"?"text-emerald-700":i.condition==="Not checked"?"text-slate-500":"font-bold text-amber-700"}>{i.quantity??"—"}{i.expected!==null?` / ${i.expected}`:""} · {i.condition}</span></div>)}</div>
        {report.notes&&<p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{report.notes}</p>}
        <div className="mt-3 flex flex-wrap gap-2"><button className={button} type="button" onClick={()=>showReport(report)}><FileText className="mr-1 inline h-4 w-4"/>Share / download report</button>
        {report.has_photo&&<button className={button} type="button" onClick={async()=>{try{const result=await request({action:"photo",reportId:report.id});setImage({url:result.url,id:report.id});}catch(e){setError(e instanceof Error?e.message:"Cannot open photo.");}}}>View photo</button>}</div>
        {image?.id===report.id&&<div className="mt-3"><img src={image.url} alt="Inspection photo" className="max-h-96 rounded-xl object-contain"/><button className={button+" mt-2"} onClick={()=>setImage(null)}>Close photo</button></div>}
      </details>)}
      {data&&data.reports.length===100&&<p className="mt-3 text-xs text-slate-500">Showing the latest 100 reports. {office?"Filter by property to narrow results.":""}</p>}
    </section>
  </main>;
}
