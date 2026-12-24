import { reportAreaTitle, reportCounts, type HomeReport, type HomeItem } from "./home-inventory-format";

const WIDTH=900, PAGE_LIMIT=2150, LEFT=34, INNER=832;
const ink="#152641", muted="#53657a", navy="#122243", border="#e2eaf0", teal="#087e76";
type Measure=(line:string,font:string)=>number;
type Block={kind:"area";text:string}|{kind:"item";item:HomeItem;name:string[];notes:string[]}|{kind:"note";lines:string[]};
type Page={blocks:Block[];height:number};
type Layout={pages:Page[];property:string[];cleaner:string[];area:string[];bodyTop:number;title:string};
function wrap(text:string,width:number,font:string,measure:Measure):string[] {
  const lines:string[]=[];
  for(const paragraph of text.replace(/\r/g,"").split("\n")){
    let line="";
    for(const word of paragraph.trim().split(/\s+/).filter(Boolean)){
      if(line && measure(line+" "+word,font)>width){lines.push(line);line="";}
      if(measure(word,font)>width){
        for(const char of Array.from(word)){
          if(line&&measure(line+char,font)>width){lines.push(line);line="";}
          line+=char;
        }
      } else line+=(line?" ":"")+word;
    }
    lines.push(line);
  }
  return lines;
}
const bold="700 23px Arial, sans-serif", normal="400 20px Arial, sans-serif";
function blockHeight(b:Block):number{
  if(b.kind==="area")return 48;
  if(b.kind==="note")return 57+25*b.lines.length;
  return Math.max(88,22+27*b.name.length+(b.notes.length?8+25*b.notes.length:0));
}
/** Deterministic layout used by both PNG and PDF. Paginate rather than cut rows. */
export function layoutHomeReport(report:HomeReport,measure:Measure):Layout{
  const title=reportAreaTitle(report.items);
  const property=wrap(report.property_name||"Unknown property",450,bold,measure);
  const cleaner=wrap(report.employee_name||"Unknown cleaner",286,bold,measure);
  const area=wrap(title,750,"700 29px Arial, sans-serif",measure);
  const bodyTop=390+Math.max(property.length,cleaner.length)*28+area.length*34;
  const pages:Page[]=[];
  let blocks:Block[]=[], height=bodyTop;
  function flush(){if(blocks.length){pages.push({blocks,height:height+64});blocks=[];height=bodyTop;}}
  function add(b:Block){const h=blockHeight(b);if(blocks.length&&height+h+64>PAGE_LIMIT)flush();blocks.push(b);height+=h;}
  const groups=new Map<string,HomeItem[]>();
  for(const item of report.items){const group=groups.get(item.category)??[];group.push(item);groups.set(item.category,group);}
  for(const [category,items] of groups){
    let previousPage=-1;
    for(const item of items){
      const b:Block={kind:"item",item,name:wrap(item.name,480,bold,measure),notes:item.notes?wrap(item.notes,480,normal,measure):[]};
      const needsHeading=groups.size>1&&(previousPage!==pages.length||!blocks.length);
      if(blocks.length&&height+blockHeight(b)+(needsHeading?48:0)+64>PAGE_LIMIT)flush();
      if(groups.size>1&&(previousPage!==pages.length||!blocks.length))add({kind:"area",text:category});
      add(b);previousPage=pages.length;
    }
  }
  if(report.notes.trim()){
    const lines=wrap(report.notes,INNER-40,normal,measure);
    let pos=0;
    while(pos<lines.length){
      const capacity=Math.floor((PAGE_LIMIT-height-64-57)/25);
      if(capacity<1&&blocks.length){flush();continue;}
      const take=Math.max(1,Math.min(capacity,lines.length-pos));
      add({kind:"note",lines:lines.slice(pos,pos+take)});
      pos+=take;
    }
  }
  flush();
  return {pages,property,cleaner,area,bodyTop,title};
}

function context(canvas:HTMLCanvasElement){const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Image generation is unavailable on this device.");return ctx;}
function rect(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,color:string,stroke?:string){
  ctx.beginPath();
  if(typeof ctx.roundRect==="function")ctx.roundRect(x,y,w,h,r);
  else {
    ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);
    ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);
    ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
  }
  ctx.fillStyle=color;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,font:string,color:string,align:CanvasTextAlign="left"){
  ctx.font=font;ctx.fillStyle=color;ctx.textBaseline="top";ctx.textAlign=align;ctx.fillText(value,x,y);
}
function lines(ctx:CanvasRenderingContext2D,values:string[],x:number,y:number,font:string,color:string,step:number){
  values.forEach((line,i)=>text(ctx,line,x,y+i*step,font,color));
}
const status:Record<HomeItem["condition"],[string,string]>={
  Good:["#e5f6ed","#187448"],Damaged:["#fff0dc","#a35c0b"],Missing:["#fee7e7","#a62c31"],"Not checked":["#edf1f5","#596779"]
};
function renderPage(report:HomeReport,layout:Layout,page:Page,i:number):HTMLCanvasElement{
  const canvas=document.createElement("canvas");canvas.width=WIDTH;canvas.height=page.height;
  const ctx=context(canvas);
  ctx.fillStyle="#f0f5f8";ctx.fillRect(0,0,WIDTH,page.height);
  rect(ctx,16,16,WIDTH-32,page.height-32,24,"#ffffff",border);
  rect(ctx,16,16,WIDTH-32,146,24,navy);
  ctx.fillStyle=navy;ctx.fillRect(16,105,WIDTH-32,57);
  rect(ctx,LEFT+12,33,236,32,16,"#263a60");
  text(ctx,"PURESPACE CLEANING",LEFT+28,41,"700 16px Arial, sans-serif","#e7f0f8");
  text(ctx,"Home Inventory Report",LEFT+12,77,"700 37px Arial, sans-serif","#ffffff");
  text(ctx,"Household items • Area inspection",LEFT+12,125,"400 19px Arial, sans-serif","#c4d3e4");
  const cardH=58+Math.max(layout.property.length,layout.cleaner.length)*28;
  rect(ctx,LEFT,178,490,cardH,16,"#f0f6fc");
  rect(ctx,LEFT+506,178,326,cardH,16,"#eef9f5");
  text(ctx,"PROPERTY",LEFT+20,192,"700 14px Arial, sans-serif","#286297");
  text(ctx,"CLEANER",LEFT+524,192,"700 14px Arial, sans-serif",teal);
  lines(ctx,layout.property,LEFT+20,216,bold,ink,28);
  lines(ctx,layout.cleaner,LEFT+524,216,bold,ink,28);
  let y=178+cardH+14;
  const date=report.inspection_date.split("-").reverse().join("/");
  const counts=reportCounts(report.items);
  rect(ctx,LEFT,y,INNER,42,12,"#f4f7fa");
  text(ctx,"DATE  "+date,LEFT+18,y+11,"700 17px Arial, sans-serif",ink);
  text(ctx,counts.checked+" checked",LEFT+478,y+11,"700 17px Arial, sans-serif",teal,"right");
  text(ctx,counts.issues+" issue"+(counts.issues===1?"":"s"),LEFT+INNER-18,y+11,"700 17px Arial, sans-serif",counts.issues?"#a35c0b":teal,"right");
  y+=54;
  rect(ctx,LEFT,y,INNER,layout.area.length*34+30,14,"#eaf6f4");
  lines(ctx,layout.area,LEFT+18,y+14,"700 29px Arial, sans-serif",teal,34);
  y=layout.bodyTop-32;
  text(ctx,"ITEM",LEFT+14,y,"700 15px Arial, sans-serif",muted);
  text(ctx,"OBSERVED",LEFT+570,y,"700 15px Arial, sans-serif",muted,"center");
  text(ctx,"CONDITION",LEFT+730,y,"700 15px Arial, sans-serif",muted,"center");
  y=layout.bodyTop;
  for(const b of page.blocks){
    const h=blockHeight(b);
    if(b.kind==="area"){rect(ctx,LEFT,y,INNER,38,10,"#eaf2f7");text(ctx,b.text,LEFT+15,y+10,"700 19px Arial, sans-serif",ink);}
    else if(b.kind==="note"){
      rect(ctx,LEFT,y+6,INNER,h-12,14,"#fff8e9");
      text(ctx,"INSPECTION NOTES",LEFT+18,y+17,"700 15px Arial, sans-serif","#8b5b17");
      lines(ctx,b.lines,LEFT+18,y+41,normal,ink,25);
    }else{
      ctx.fillStyle=border;ctx.fillRect(LEFT,y+h-1,INNER,1);
      lines(ctx,b.name,LEFT+14,y+14,bold,ink,27);
      if(b.notes.length)lines(ctx,b.notes,LEFT+14,y+14+27*b.name.length+6,normal,muted,25);
      rect(ctx,LEFT+520,y+12,100,37,12,"#eaf4fc");
      text(ctx,b.item.quantity===null?"—":String(b.item.quantity),LEFT+570,y+17,"700 26px Arial, sans-serif","#175a88","center");
      if(b.item.expected!==null)text(ctx,"Expected "+b.item.expected,LEFT+570,y+54,"400 15px Arial, sans-serif",muted,"center");
      const [bg,fg]=status[b.item.condition]??status["Not checked"];
      rect(ctx,LEFT+645,y+15,170,31,15,bg);
      text(ctx,b.item.condition,LEFT+730,y+21,"700 17px Arial, sans-serif",fg,"center");
    }
    y+=h;
  }
  text(ctx,"PURESPACE Cleaning  •  Report #"+report.id,LEFT+12,page.height-42,"400 15px Arial, sans-serif",muted);
  text(ctx,`${i+1} / ${layout.pages.length}`,WIDTH-LEFT-12,page.height-42,"400 15px Arial, sans-serif",muted,"right");
  return canvas;
}

export type ReportFiles={images:File[];pdf:File};
function png(canvas:HTMLCanvasElement):Promise<Blob>{
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not generate report image.")),"image/png"));
}
/** Browser only. No external service, no upload, no automatic WhatsApp send. */
export async function createHomeReportFiles(report:HomeReport):Promise<ReportFiles>{
  const ctx=context(document.createElement("canvas"));
  const layout=layoutHomeReport(report,(value,font)=>{ctx.font=font;return ctx.measureText(value).width;});
  if(!layout.pages.length)throw new Error("There are no items to export.");
  const {jsPDF}=await import("jspdf");
  const pdf=new jsPDF({unit:"mm",format:"letter",compress:true});
  const safe=layout.title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,50);
  const base=`PURESPACE-Home-Inventory-${safe}-${report.inspection_date}-${report.id}`;
  const images:File[]=[];
  for(let i=0;i<layout.pages.length;i++){
    const canvas=renderPage(report,layout,layout.pages[i],i);
    const blob=await png(canvas);
    images.push(new File([blob],base+(layout.pages.length>1?`-page-${i+1}`:"")+".png",{type:"image/png"}));
    if(i>0)pdf.addPage();
    const w=pdf.internal.pageSize.getWidth(),h=pdf.internal.pageSize.getHeight(),scale=Math.min((w-16)/canvas.width,(h-16)/canvas.height);
    pdf.addImage(new Uint8Array(await blob.arrayBuffer()),"PNG",(w-canvas.width*scale)/2,8,canvas.width*scale,canvas.height*scale);
    canvas.width=1;canvas.height=1;
  }
  return {images,pdf:new File([pdf.output("blob")],base+".pdf",{type:"application/pdf"})};
}
