import { NextResponse } from "next/server";
import { requireCleanerSession, requireOfficeSession } from "@/lib/auth/authorization";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { assignedEmployees, positiveId, torontoDate, type Cleaning } from "@/lib/communication-format";
import { validateAreaInspection } from "@/lib/home-inventory-format";
import { createHash, randomUUID } from "node:crypto";
export const runtime="nodejs";
export const dynamic="force-dynamic";

const bucket="home-inventory-private";
const reportFields="id,property_id,employee_id,schedule_id,inspection_date,items,notes,photo_path,created_at,property_name,employee_name";
function publicReport<T extends {photo_path:unknown}>(row:T) {
  const {photo_path,...report}=row;
  return {...report,has_photo:!!photo_path};
}
function fail(error:string,status=400){return NextResponse.json({success:false,error},{status});}
const ok=(data:unknown)=>NextResponse.json({success:true,data});
function eligibleStatus(status:string){return ["scheduled","completed","in progress"].includes(String(status).toLowerCase());}

async function cleanerJobs(employeeId:number) {
  const {data:schedules,error}=await db.from("schedule").select("id, property_id, employee_id, cleaning_date,status").eq("cleaning_date",torontoDate()).order("id");
  if(error)throw error;
  if((schedules?.length??0)>=1000)throw new Error("Too many schedules.");
  const rows=(schedules??[]).filter(s=>eligibleStatus(s.status));
  if(!rows.length)return [];
  const assignmentResult=await db.from("schedule_assignments").select("schedule_id,employee_id").in("schedule_id",rows.map(s=>s.id));
  if(assignmentResult.error)throw assignmentResult.error;
  if((assignmentResult.data?.length??0)>=1000)throw new Error("Too many assignments.");
  return rows.filter(s=>assignedEmployees(s as Cleaning,assignmentResult.data??[]).includes(employeeId));
}
function validPhoto(file:File,bytes:Buffer) {
  const header=bytes.subarray(0,12);
  return file.type==="image/jpeg"?header[0]===255&&header[1]===216&&header[2]===255:
    file.type==="image/png"?header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):
    file.type==="image/webp"?header.toString("ascii",0,4)==="RIFF"&&header.toString("ascii",8,12)==="WEBP":false;
}

export async function POST(request:Request) {
  try {
    const office=await requireOfficeSession();
    const cleaner=office?null:await requireCleanerSession();
    if(!office&&!cleaner)return fail("Unauthorized",401);
    if(request.headers.get("content-type")?.includes("multipart/form-data")) {
      if(!cleaner)return fail("Only assigned cleaners may submit inspections.",403);
      const form=await request.formData();
      const scheduleId=positiveId(form.get("scheduleId"));
      const submissionId=String(form.get("submissionId")||"");
      if(!scheduleId||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(submissionId))return fail("Invalid inspection request.");
      let items;
      try{items=validateAreaInspection(JSON.parse(String(form.get("items")||"[]")),form.get("area"),form.get("room")??"");}catch(e){return fail(e instanceof Error?e.message:"Invalid inventory.");}
      const notes=String(form.get("notes")||"").trim();
      if(notes.length>2000)return fail("Notes are too long.");
      const photo=form.get("photo");
      let bytes:Buffer|null=null;
      if(photo instanceof File&&photo.size>0) {
        if(photo.size>2097152)return fail("Photo must be 2 MB or smaller.");
        bytes=Buffer.from(await photo.arrayBuffer());
        if(!validPhoto(photo,bytes))return fail("Choose a valid JPEG, PNG or WEBP photo.");
      }
      const payloadHash=createHash("sha256").update(JSON.stringify([scheduleId,items,notes])).update(bytes||Buffer.alloc(0)).digest("hex");
      const previous=await db.from("home_inventory_inspections").select(`${reportFields},payload_hash`).eq("submission_id",submissionId).maybeSingle();
      if(previous.error)throw previous.error;
      if(previous.data) {
        const {payload_hash,...prior}=previous.data;
        return Number(prior.employee_id)===cleaner.employeeId&&Number(prior.schedule_id)===scheduleId&&payload_hash===payloadHash?ok(publicReport(prior)):fail("This submission ID was already used. Start a new inspection.",409);
      }
      const job=(await cleanerJobs(cleaner.employeeId)).find(s=>Number(s.id)===scheduleId);
      if(!job)return fail("This cleaning is not assigned to you today.",403);
      const [property,employee]=await Promise.all([
        db.from("properties").select("name").eq("id",job.property_id).single(),
        db.from("employees").select("name").eq("id",cleaner.employeeId).single()
      ]);
      if(property.error||employee.error||!property.data||!employee.data)throw new Error("Could not resolve property and cleaner.");
      let photoPath:string|null=null;
      if(photo instanceof File&&bytes) {
        const extension=photo.type==="image/jpeg"?"jpg":photo.type==="image/png"?"png":"webp";
        photoPath=`${job.property_id}/${cleaner.employeeId}/${randomUUID()}.${extension}`;
        const {error}=await db.storage.from(bucket).upload(photoPath,bytes,{contentType:photo.type,upsert:false});
        if(error)throw error;
      }
      const {data,error}=await db.from("home_inventory_inspections").insert({property_id:job.property_id,property_name:property.data.name,employee_id:cleaner.employeeId,employee_name:employee.data.name,payload_hash:payloadHash,schedule_id:scheduleId,inspection_date:job.cleaning_date,items,notes,photo_path:photoPath,submission_id:submissionId}).select(reportFields).single();
      if(error){
        if(error.code==="23505"){
          if(photoPath)await db.storage.from(bucket).remove([photoPath]);
          const existing=await db.from("home_inventory_inspections").select(reportFields).eq("submission_id",submissionId).eq("employee_id",cleaner.employeeId).eq("schedule_id",scheduleId).eq("payload_hash",payloadHash).maybeSingle();
          if(existing.data)return ok(publicReport(existing.data));
        }
        throw error;
      }
      return ok(publicReport(data));
    }
    const body=await request.json();
    if(body.action==="list"){
      const jobs=cleaner?await cleanerJobs(cleaner.employeeId):[];
      const ids=[...new Set(jobs.map(j=>Number(j.property_id)))];
      let propertyQuery=db.from("properties").select("id,name,address").order("name");
      if(cleaner)propertyQuery=propertyQuery.in("id",ids.length?ids:[-1]);
      const propertyResult=await propertyQuery;
      if(propertyResult.error)throw propertyResult.error;
      let query=db.from("home_inventory_inspections").select(reportFields).order("created_at",{ascending:false}).limit(100);
      if(cleaner)query=query.eq("employee_id",cleaner.employeeId);
      if(body.propertyId){
        const propertyId=positiveId(body.propertyId);
        if(!propertyId)return fail("Invalid property.");
        query=query.eq("property_id",propertyId);
      }
      const reportResult=await query;
      if(reportResult.error)throw reportResult.error;
      return ok({role:office?"office":"cleaner",jobs,properties:propertyResult.data??[],reports:(reportResult.data??[]).map(publicReport)});
    }
    if(body.action==="photo"){
      const reportId=positiveId(body.reportId);
      if(!reportId)return fail("Invalid inspection.");
      let query=db.from("home_inventory_inspections").select("photo_path").eq("id",reportId);
      if(cleaner)query=query.eq("employee_id",cleaner.employeeId);
      const {data,error}=await query.maybeSingle();
      if(error)throw error;
      if(!data?.photo_path)return fail("Photo not found.",404);
      const signed=await db.storage.from(bucket).createSignedUrl(data.photo_path,120);
      if(signed.error||!signed.data?.signedUrl)return fail("Unable to open photo.",500);
      return ok({url:signed.data.signedUrl});
    }
    return fail("Invalid action.");
  }catch(error){
    console.error("Home inventory request failed",error);
    return fail("Unable to process home inventory. Check migration and server logs.",500);
  }
}
