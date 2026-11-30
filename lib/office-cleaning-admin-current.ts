
import "server-only";

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getOfficeCleaningAdminSession } from "@/lib/office-cleaning-admin-auth";

export async function getCurrentOfficeCleaningAdmin() {
  try {
    const session = await getOfficeCleaningAdminSession();

    if (!session) return null;

    const { data: admin, error } = await supabaseAdmin
      .from("office_cleaning_admins")
      .select("id, full_name, email, role, is_active")
      .eq("id", session.id)
      .maybeSingle();

    if (error || !admin || !admin.is_active) {
      return null;
    }

    if (admin.role !== "admin" && admin.role !== "manager") {
      return null;
    }

    return {
      id: admin.id,
      fullName: admin.full_name,
      email: admin.email,
      role: admin.role as "admin" | "manager",
    };
  } catch (error) {
    console.error("Office Cleaning admin verification error:", error);
    return null;
  }
}
