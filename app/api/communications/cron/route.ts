import { NextResponse } from "next/server";
import { communicationConfig, communicationOverview, sendCommunication } from "@/lib/communications";
import { torontoDate } from "@/lib/communication-format";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization")!==`Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({success:false,error:"Unauthorized"},{status:401});
  const providerConfig=communicationConfig();
  if (!providerConfig.autoWhatsAppAllowed && !providerConfig.autoEmailAllowed) return NextResponse.json({success:true,message:"Automatic sending disabled."});
  try {
    const date=torontoDate(new Date(),1);
    const overview=await communicationOverview(date);
    const config=overview.config;
    const candidates=overview.drafts.filter(d=>d.enabled && !d.issue && !d.delivery && (d.channel==="whatsapp"?config.autoWhatsApp:config.autoEmail));
    // Bounded concurrency; individual failures are recorded separately.
    const counts: Record<string,number>={accepted:0,failed:0,uncertain:0,skipped:0};
    for(let i=0;i<candidates.length;i+=8) {
      const results=await Promise.allSettled(candidates.slice(i,i+8).map(d=>sendCommunication(d,true)));
      for(const result of results) {
        const status=result.status==="fulfilled"?result.value.status:"uncertain";
        counts[status]=(counts[status]??0)+1;
      }
    }
    return NextResponse.json({success:true,date,counts,missingCleanerAssignments:overview.unmatchedCleaners.length,missingOwners:overview.unmatchedOwners.length});
  } catch(error) {
    console.error("Communication cron failed",error);
    return NextResponse.json({success:false,error:"Unable to process reminders."},{status:500});
  }
}
