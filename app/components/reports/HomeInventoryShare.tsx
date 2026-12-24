"use client";
import {useEffect,useState,useRef} from "react";
import {Download, FileText, Image as ImageIcon, Send, X} from "lucide-react";
import {createHomeReportFiles,type ReportFiles} from "@/lib/home-inventory-export";
import {reportAreaTitle,type HomeReport} from "@/lib/home-inventory-format";

const secondary="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-[#1F4E79] hover:bg-slate-50 disabled:opacity-50";
function canShare(files:File[]):boolean {
  try{return typeof navigator.share==="function"&&typeof navigator.canShare==="function"&&navigator.canShare({files});}
  catch{return false;}
}
function download(file:File){
  const url=URL.createObjectURL(file);const link=document.createElement("a");
  link.href=url;link.download=file.name;document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export default function HomeInventoryShare({report,onClose}:{report:HomeReport;onClose:()=>void}){
  const [files,setFiles]=useState<ReportFiles|null>(null);
  const [previews,setPreviews]=useState<string[]>([]);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [attempt,setAttempt]=useState(0);
  const [sharing,setSharing]=useState(false);
  const active=useRef(false);
  useEffect(()=>{
    let cancelled=false;let urls:string[]=[];
    active.current=true;
    setFiles(null);setPreviews([]);setError("");setMessage("");
    createHomeReportFiles(report).then(result=>{
      if(cancelled)return;
      urls=result.images.map(file=>URL.createObjectURL(file));setFiles(result);setPreviews(urls);
    }).catch(e=>{if(!cancelled)setError(e instanceof Error?e.message:"Could not prepare report.");});
    return ()=>{cancelled=true;active.current=false;urls.forEach(url=>URL.revokeObjectURL(url));};
  },[report,attempt]);
  async function share(kind:"image"|"pdf"){
    if(!files||sharing)return;
    const selected=kind==="image"?files.images:[files.pdf];
    if(!canShare(selected)){setMessage("File sharing is not available here. Download the report and attach it in WhatsApp.");return;}
    setError("");setMessage("");setSharing(true);
    // Files are prepared before the click, so the native share sheet opens within the user gesture.
    try{
      await navigator.share({files:selected,title:"PURESPACE Home Inventory"});
      if(active.current)setMessage("Share sheet completed. Confirm the report was sent in WhatsApp.");
    }catch(e){
      if(active.current&&(!(e instanceof Error)||e.name!=="AbortError"))setError("Sharing did not complete. You can download the file and attach it in WhatsApp.");
    }finally{if(active.current)setSharing(false);}
  }
  return <section aria-label="Saved report export" className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-sm">
    <header className="flex items-start justify-between gap-3 bg-[#142746] p-5 text-white">
      <div><p className="text-xs font-bold uppercase tracking-widest text-emerald-200">Saved report #{report.id}</p><h2 className="mt-1 text-xl font-black">{reportAreaTitle(report.items)}</h2><p className="mt-1 text-sm text-slate-200">{report.property_name}</p></div>
      <button type="button" aria-label="Close report preview" onClick={onClose} className="rounded-full bg-white/10 p-2"><X className="h-5 w-5"/></button>
    </header>
    <div className="space-y-4 p-4 sm:p-5">
      {!files&&!error&&<p role="status" className="text-sm text-slate-600">Preparing your report image and PDF…</p>}
      {error&&<div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error} {!files&&<button className="font-bold underline" onClick={()=>setAttempt(v=>v+1)}>Try again</button>}</div>}
      {message&&<p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-[#1F4E79]">{message}</p>}
      {files&&<>
        <div className="grid gap-2 sm:grid-cols-2">
          {canShare(files.images)&&<button disabled={sharing} onClick={()=>void share("image")} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4"/>Share image to WhatsApp</button>}
          {canShare([files.pdf])&&<button disabled={sharing} onClick={()=>void share("pdf")} className={secondary}><FileText className="h-4 w-4"/>Share PDF</button>}
          <button onClick={()=>download(files.pdf)} className={secondary}><Download className="h-4 w-4"/>Download PDF</button>
          {files.images.map((file,index)=><button key={file.name} className={secondary} onClick={()=>download(file)}><ImageIcon className="h-4 w-4"/>Download image{files.images.length>1?` ${index+1}`:""}</button>)}
        </div>
        <p className="text-xs leading-relaxed text-slate-500">{canShare(files.images)?"Choose WhatsApp in your phone’s share menu, select the recipient, and send.":"Download the image or PDF and attach it in WhatsApp. This browser does not support sharing these image files directly."} {files.images.length>1?"This longer report has multiple image pages. ":""}The optional inspection photo remains private and is not included in this report.</p>
        <button type="button" className={secondary+" w-full"} onClick={onClose}>Done — close report</button>
        <div className="space-y-3 rounded-2xl bg-slate-100 p-2 sm:p-4">
          {previews.map((url,index)=><img key={url} src={url} alt={`Home inventory report, page ${index+1}`} className="mx-auto block h-auto w-full max-w-[560px] rounded-lg border border-slate-200"/>)}
        </div>
      </>}
    </div>
  </section>;
}
