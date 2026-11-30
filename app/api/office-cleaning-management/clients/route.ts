
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getCurrentOfficeCleaningAdmin } from "@/lib/office-cleaning-admin-current";
import { hashOfficeClientPassword } from "@/lib/office-client-password";

export const runtime = "nodejs";

async function authorize() {
  const admin = await getCurrentOfficeCleaningAdmin();

  if (!admin || !["admin", "manager"].includes(admin.role)) {
    return null;
  }

  return admin;
}

// GET: Retrieve all office cleaning clients
export async function GET() {
  try {
    const admin = await authorize();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized. Please log in again." },
        { status: 401 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("office_clients")
      .select(
        "id, contact_name, company_name, email, is_active, created_at"
      )
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Office clients GET error:", error);

      return NextResponse.json(
        { error: "Could not retrieve office clients." },
        { status: 500 }
      );
    }

    return NextResponse.json({ clients: data || [] });
  } catch (error) {
    console.error("Office clients GET exception:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}

// POST: Create a new office cleaning client
export async function POST(request: Request) {
  try {
    const admin = await authorize();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized. Please log in again." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const contactName =
      typeof body.contact_name === "string"
        ? body.contact_name.trim()
        : "";

    const companyName =
      typeof body.company_name === "string"
        ? body.company_name.trim()
        : "";

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body.password === "string"
        ? body.password
        : "";

    if (!contactName || !companyName || !email || !password) {
      return NextResponse.json(
        { error: "Please complete all required fields." },
        { status: 400 }
      );
    }

    if (contactName.length > 120 || companyName.length > 160) {
      return NextResponse.json(
        { error: "The name entered is too long." },
        { status: 400 }
      );
    }

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 8 || password.length > 128) {
      return NextResponse.json(
        { error: "Password must contain between 8 and 128 characters." },
        { status: 400 }
      );
    }

    const { data: existingClient, error: lookupError } = await supabaseAdmin
      .from("office_clients")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (lookupError) {
      console.error("Office client lookup error:", lookupError);

      return NextResponse.json(
        { error: "Could not verify the client email." },
        { status: 500 }
      );
    }

    if (existingClient) {
      return NextResponse.json(
        { error: "A client with this email address already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await hashOfficeClientPassword(password);

    const { data: newClient, error: insertError } = await supabaseAdmin
      .from("office_clients")
      .insert({
        contact_name: contactName,
        company_name: companyName,
        email,
        password_hash: passwordHash,
        is_active: true,
      })
      .select(
        "id, contact_name, company_name, email, is_active, created_at"
      )
      .single();

    if (insertError) {
      console.error("Office client creation error:", insertError);

      if (insertError.code === "23505") {
        return NextResponse.json(
          { error: "A client with this email address already exists." },
          { status: 409 }
        );
      }

      return NextResponse.json(
        { error: "Could not create the client. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message: "Client created successfully.",
        client: newClient,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Office client POST exception:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
