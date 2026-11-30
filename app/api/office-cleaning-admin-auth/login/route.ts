
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { verifyOfficeCleaningAdminPassword } from "@/lib/office-cleaning-admin-password";
import { createOfficeCleaningAdminSession } from "@/lib/office-cleaning-admin-auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    const password =
      typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const { data: admin, error } = await supabaseAdmin
      .from("office_cleaning_admins")
      .select("id, full_name, email, password_hash, role, is_active")
      .ilike("email", email)
      .maybeSingle();

    if (error) {
      console.error("Office Cleaning admin lookup error:", error);

      return NextResponse.json(
        { error: "Unable to sign in. Please try again." },
        { status: 500 }
      );
    }

    if (!admin || !admin.is_active) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const passwordIsValid =
      await verifyOfficeCleaningAdminPassword(
        password,
        admin.password_hash
      );

    if (!passwordIsValid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (admin.role !== "admin" && admin.role !== "manager") {
      return NextResponse.json(
        { error: "This account does not have management access." },
        { status: 403 }
      );
    }

    await createOfficeCleaningAdminSession({
      id: admin.id,
      email: admin.email,
      role: admin.role,
    });

    return NextResponse.json({
      success: true,
      admin: {
        id: admin.id,
        fullName: admin.full_name,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    console.error("Office Cleaning admin login error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 }
    );
  }
}
