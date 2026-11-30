
import { NextResponse } from "next/server";
import { getCurrentOfficeCleaningAdmin } from "@/lib/office-cleaning-admin-current";

export async function GET() {
  try {
    const admin = await getCurrentOfficeCleaningAdmin();

    if (!admin) {
      return NextResponse.json(
        { authenticated: false, admin: null },
        { status: 401 }
      );
    }

    return NextResponse.json({
      authenticated: true,
      admin,
    });
  } catch (error) {
    console.error("Office Cleaning admin session error:", error);

    return NextResponse.json(
      { authenticated: false, error: "Unable to verify session." },
      { status: 500 }
    );
  }
}
