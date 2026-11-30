
import { NextRequest, NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  createOfficeClientSessionToken,
  getOfficeClientSessionCookieOptions,
} from "@/lib/office-client-auth";
import { verifyOfficeClientPassword } from "@/lib/office-client-password";

export const runtime = "nodejs";

type OfficeClientRecord = {
  id: string;
  email: string;
  contact_name: string;
  company_name: string | null;
  password_hash: string;
  is_active: boolean;
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body.password === "string"
        ? body.password
        : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Ingresa tu correo electrónico y contraseña." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("office_clients")
      .select(
        "id, email, contact_name, company_name, password_hash, is_active"
      )
      .ilike("email", email)
      .maybeSingle();

    if (error) {
      console.error("Office Client login database error:", error);

      return NextResponse.json(
        { error: "No fue posible iniciar sesión. Inténtalo nuevamente." },
        { status: 500 }
      );
    }

    const client = data as OfficeClientRecord | null;

    if (
      !client ||
      !client.is_active ||
      !(await verifyOfficeClientPassword(
        password,
        client.password_hash
      ))
    ) {
      return NextResponse.json(
        { error: "Correo electrónico o contraseña incorrectos." },
        { status: 401 }
      );
    }

    const token = createOfficeClientSessionToken(client.id);
    const cookieOptions = getOfficeClientSessionCookieOptions();

    const response = NextResponse.json({
      success: true,
      client: {
        id: client.id,
        email: client.email,
        contactName: client.contact_name,
        companyName: client.company_name,
      },
    });

    response.cookies.set({
      ...cookieOptions,
      value: token,
    });

    return response;
  } catch (error) {
    console.error("Office Client login error:", error);

    return NextResponse.json(
      { error: "Ocurrió un error al iniciar sesión." },
      { status: 500 }
    );
  }
}
