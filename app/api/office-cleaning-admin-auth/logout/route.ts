
import { NextResponse } from "next/server";
import { clearOfficeCleaningAdminSession } from "@/lib/office-cleaning-admin-auth";

export async function POST() {
  try {
    await clearOfficeCleaningAdminSession();

    return NextResponse.json({
      success: true,
      message: "Office Cleaning Management session closed successfully.",
    });
  } catch (error) {
    console.error("Office Cleaning admin logout error:", error);

    return NextResponse.json(
      { error: "Unable to close the session." },
      { status: 500 }
    );
  }
}
