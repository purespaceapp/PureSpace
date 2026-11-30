
import "server-only";

import { cookies } from "next/headers";

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  OFFICE_CLIENT_COOKIE_NAME,
  verifyOfficeClientSessionToken,
} from "@/lib/office-client-auth";

export type CurrentOfficeClient = {
  id: string;
  email: string;
  contactName: string;
  companyName: string | null;
};

export async function getCurrentOfficeClient(): Promise<CurrentOfficeClient | null> {
  try {
    const cookieStore = await cookies();

    const token = cookieStore.get(
      OFFICE_CLIENT_COOKIE_NAME
    )?.value;

    if (!token) {
      return null;
    }

    const session = verifyOfficeClientSessionToken(token);

    if (!session) {
      return null;
    }

    const { data, error } = await supabaseAdmin
      .from("office_clients")
      .select("id, email, contact_name, company_name, is_active")
      .eq("id", session.clientId)
      .maybeSingle();

    if (error || !data || !data.is_active) {
      return null;
    }

    return {
      id: data.id,
      email: data.email,
      contactName: data.contact_name,
      companyName: data.company_name,
    };
  } catch (error) {
    console.error("Office Client session verification error:", error);
    return null;
  }
}
