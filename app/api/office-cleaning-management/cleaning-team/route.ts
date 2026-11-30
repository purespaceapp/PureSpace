
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getCurrentOfficeCleaningAdmin } from "@/lib/office-cleaning-admin-current";

async function authorize() {
  const admin = await getCurrentOfficeCleaningAdmin();

  if (!admin || !["admin", "manager"].includes(admin.role)) {
    return null;
  }

  return admin;
}

// GET: Retrieve all Office Cleaning team members.
export async function GET() {
  try {
    const admin = await authorize();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized access." },
        { status: 401 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("office_cleaning_team")
      .select(
        "id, full_name, email, phone, address, position, hire_date, is_active, created_at, updated_at"
      )
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching cleaning team:", error);

      return NextResponse.json(
        { error: "Could not retrieve team members." },
        { status: 500 }
      );
    }

    return NextResponse.json({ team: data ?? [] });
  } catch (error) {
    console.error("Cleaning team GET error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}

// POST: Register a new Office Cleaning team member.
export async function POST(request: Request) {
  try {
    const admin = await authorize();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized access." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const fullName =
      typeof body.full_name === "string" ? body.full_name.trim() : "";

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const phone =
      typeof body.phone === "string" ? body.phone.trim() : "";

    const address =
      typeof body.address === "string" ? body.address.trim() : "";

    const position =
      typeof body.position === "string" && body.position.trim()
        ? body.position.trim()
        : "Cleaner";

    const hireDate =
      typeof body.hire_date === "string" && body.hire_date.trim()
        ? body.hire_date.trim()
        : null;

    if (!fullName) {
      return NextResponse.json(
        { error: "Full name is required." },
        { status: 400 }
      );
    }

    if (fullName.length > 150 || position.length > 100) {
      return NextResponse.json(
        { error: "Name or position is too long." },
        { status: 400 }
      );
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (email.length > 254 || phone.length > 40 || address.length > 300) {
      return NextResponse.json(
        { error: "One or more fields are too long." },
        { status: 400 }
      );
    }

    if (hireDate && !/^\d{4}-\d{2}-\d{2}$/.test(hireDate)) {
      return NextResponse.json(
        { error: "Please enter a valid hire date." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("office_cleaning_team")
      .insert({
        full_name: fullName,
        email: email || null,
        phone: phone || null,
        address: address || null,
        position,
        hire_date: hireDate,
        is_active: true,
      })
      .select(
        "id, full_name, email, phone, address, position, hire_date, is_active, created_at, updated_at"
      )
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "A team member with this email already exists." },
          { status: 409 }
        );
      }

      console.error("Error creating team member:", error);

      return NextResponse.json(
        { error: "Could not create team member." },
        { status: 500 }
      );
    }

    return NextResponse.json({ teamMember: data }, { status: 201 });
  } catch (error) {
    console.error("Cleaning team POST error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}

// PATCH: Update an existing team member or change their status.
export async function PATCH(request: Request) {
  try {
    const admin = await authorize();

    if (!admin) {
      return NextResponse.json(
        { error: "Unauthorized access." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const id = typeof body.id === "string" ? body.id.trim() : "";

    if (!id) {
      return NextResponse.json(
        { error: "Team member ID is required." },
        { status: 400 }
      );
    }

    const updates: Record<string, string | boolean | null> = {};

    if (body.full_name !== undefined) {
      if (typeof body.full_name !== "string" || !body.full_name.trim()) {
        return NextResponse.json(
          { error: "Full name cannot be empty." },
          { status: 400 }
        );
      }

      updates.full_name = body.full_name.trim();
    }

    if (body.email !== undefined) {
      const email =
        typeof body.email === "string"
          ? body.email.trim().toLowerCase()
          : "";

      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { error: "Please enter a valid email address." },
          { status: 400 }
        );
      }

      updates.email = email || null;
    }

    if (body.phone !== undefined) {
      updates.phone =
        typeof body.phone === "string" && body.phone.trim()
          ? body.phone.trim()
          : null;
    }

    if (body.address !== undefined) {
      updates.address =
        typeof body.address === "string" && body.address.trim()
          ? body.address.trim()
          : null;
    }

    if (body.position !== undefined) {
      if (typeof body.position !== "string" || !body.position.trim()) {
        return NextResponse.json(
          { error: "Position cannot be empty." },
          { status: 400 }
        );
      }

      updates.position = body.position.trim();
    }

    if (body.hire_date !== undefined) {
      const hireDate =
        typeof body.hire_date === "string" ? body.hire_date.trim() : "";

      if (hireDate && !/^\d{4}-\d{2}-\d{2}$/.test(hireDate)) {
        return NextResponse.json(
          { error: "Please enter a valid hire date." },
          { status: 400 }
        );
      }

      updates.hire_date = hireDate || null;
    }

    if (body.is_active !== undefined) {
      if (typeof body.is_active !== "boolean") {
        return NextResponse.json(
          { error: "Invalid team member status." },
          { status: 400 }
        );
      }

      updates.is_active = body.is_active;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No valid changes were provided." },
        { status: 400 }
      );
    }

    updates.updated_at = new Date().toISOString();

    const { data, error } = await supabaseAdmin
      .from("office_cleaning_team")
      .update(updates)
      .eq("id", id)
      .select(
        "id, full_name, email, phone, address, position, hire_date, is_active, created_at, updated_at"
      )
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "A team member with this email already exists." },
          { status: 409 }
        );
      }

      console.error("Error updating team member:", error);

      return NextResponse.json(
        { error: "Could not update team member." },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Team member not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ teamMember: data });
  } catch (error) {
    console.error("Cleaning team PATCH error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
