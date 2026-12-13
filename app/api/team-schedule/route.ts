
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireTeamSession } from "@/lib/auth/authorization";

export const dynamic = "force-dynamic";

type ScheduleAction = "list" | "create" | "update" | "delete";

type AssignmentInput = {
  employee_id: number;
  hours_worked: number;
  hourly_pay_rate: number;
};

const SERVICE_TYPES = [
  "Airbnb Cleaning",
  "Regular Cleaning",
  "Deep Cleaning",
  "Move-Out Cleaning",
  "Office Cleaning",
  "Other",
];

const BILLING_TYPES = ["flat_rate", "hourly", "custom"];

function validId(value: unknown): number | null {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function validAmount(value: unknown): number | null {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

async function getTeamAssignments(teamId: number) {
  const [
    { data: propertyRows, error: propertyError },
    { data: memberRows, error: memberError },
  ] = await Promise.all([
    supabaseAdmin
      .from("team_properties")
      .select("property_id")
      .eq("team_id", teamId),
    supabaseAdmin
      .from("team_members")
      .select("employee_id")
      .eq("team_id", teamId),
  ]);

  if (propertyError) throw propertyError;
  if (memberError) throw memberError;

  return {
    propertyIds: (propertyRows ?? [])
      .map((row: any) => validId(row.property_id))
      .filter((id): id is number => id !== null),
    employeeIds: (memberRows ?? [])
      .map((row: any) => validId(row.employee_id))
      .filter((id): id is number => id !== null),
  };
}

async function validateAssignments(
  teamId: number,
  propertyId: number,
  employeeIds: number[]
) {
  const team = await getTeamAssignments(teamId);

  if (!team.propertyIds.includes(propertyId)) {
    return { error: "This property is not assigned to your team." };
  }

  if (
    !employeeIds.length ||
    employeeIds.some((id) => !team.employeeIds.includes(id))
  ) {
    return { error: "One or more cleaners are not assigned to your team." };
  }

  const [
    { data: property, error: propertyError },
    { data: employees, error: employeeError },
  ] = await Promise.all([
    supabaseAdmin
      .from("properties")
      .select("id, cleaner_price, company_price")
      .eq("id", propertyId)
      .maybeSingle(),
    supabaseAdmin
      .from("employees")
      .select("id, status")
      .in("id", employeeIds),
  ]);

  if (propertyError) throw propertyError;
  if (employeeError) throw employeeError;

  if (!property) return { error: "Property not found." };

  const activeIds = new Set(
    (employees ?? [])
      .filter((employee: any) => employee.status !== "Inactive")
      .map((employee: any) => Number(employee.id))
  );

  if (employeeIds.some((id) => !activeIds.has(id))) {
    return { error: "One or more selected cleaners are unavailable." };
  }

  return { property };
}

async function getScheduleWithAssignments(schedule: any) {
  const { data: assignments, error } = await supabaseAdmin
    .from("schedule_assignments")
    .select("id, schedule_id, employee_id, hours_worked, hourly_pay_rate, cleaner_pay")
    .eq("schedule_id", schedule.id)
    .order("id");

  if (error) throw error;

  return {
    ...schedule,
    assignments: assignments ?? [],
  };
}

async function saveHourlyAssignments(
  scheduleId: number,
  assignments: AssignmentInput[]
) {
  const employeeIds = assignments.map((item) => item.employee_id);

  if (new Set(employeeIds).size !== employeeIds.length) {
    throw new Error("A cleaner can only be assigned once per cleaning.");
  }

  const normalized = assignments.map((item) => ({
    schedule_id: scheduleId,
    employee_id: Number(item.employee_id),
    hours_worked: Number(item.hours_worked),
    hourly_pay_rate: Number(item.hourly_pay_rate),
  }));

  if (
    normalized.some(
      (item) =>
        !Number.isSafeInteger(item.employee_id) ||
        item.employee_id <= 0 ||
        !Number.isFinite(item.hours_worked) ||
        item.hours_worked <= 0 ||
        !Number.isFinite(item.hourly_pay_rate) ||
        item.hourly_pay_rate < 0
    )
  ) {
    throw new Error("Invalid cleaner assignment details.");
  }

  const { error: deleteError } = await supabaseAdmin
    .from("schedule_assignments")
    .delete()
    .eq("schedule_id", scheduleId);

  if (deleteError) throw deleteError;

  if (!normalized.length) return;

  const { error: insertError } = await supabaseAdmin
    .from("schedule_assignments")
    .insert(normalized);

  if (insertError) throw insertError;
}

export async function POST(request: Request) {
  const session = await requireTeamSession();

  if (!session) {
    return NextResponse.json(
      { success: false, error: "Team access required." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const action = body.action as ScheduleAction;
    const teamId = session.teamId;

    if (!["list", "create", "update", "delete"].includes(action)) {
      return NextResponse.json(
        { success: false, error: "Invalid action." },
        { status: 400 }
      );
    }

    const team = await getTeamAssignments(teamId);

    if (action === "list") {
      if (!team.propertyIds.length || !team.employeeIds.length) {
        return NextResponse.json({ success: true, schedule: [] });
      }

      const { data, error } = await supabaseAdmin
        .from("schedule")
        .select(`
          id,
          property_id,
          employee_id,
          cleaning_date,
          checkout_time,
          checkin_time,
          status,
          notes,
          service_type,
          billing_type,
          cleaner_count,
          hours_worked,
          hourly_rate,
          cleaner_pay,
          company_charge
        `)
        .in("property_id", team.propertyIds)
        .in("employee_id", team.employeeIds)
        .order("cleaning_date", { ascending: true });

      if (error) throw error;

      const schedule = await Promise.all(
        (data ?? []).map(getScheduleWithAssignments)
      );

      return NextResponse.json({ success: true, schedule });
    }

    if (action === "delete") {
      const scheduleId = validId(body.id);

      if (!scheduleId) {
        return NextResponse.json(
          { success: false, error: "A valid cleaning ID is required." },
          { status: 400 }
        );
      }

      const { data: existing, error } = await supabaseAdmin
        .from("schedule")
        .select("id, property_id, employee_id")
        .eq("id", scheduleId)
        .maybeSingle();

      if (error) throw error;

      if (
        !existing ||
        !team.propertyIds.includes(Number(existing.property_id)) ||
        !team.employeeIds.includes(Number(existing.employee_id))
      ) {
        return NextResponse.json(
          { success: false, error: "Cleaning not found for your team." },
          { status: 404 }
        );
      }

      const { error: deleteError } = await supabaseAdmin
        .from("schedule")
        .delete()
        .eq("id", scheduleId);

      if (deleteError) throw deleteError;

      return NextResponse.json({ success: true });
    }

    const scheduleId = action === "update" ? validId(body.id) : null;

    if (action === "update" && !scheduleId) {
      return NextResponse.json(
        { success: false, error: "A valid cleaning ID is required." },
        { status: 400 }
      );
    }

    if (scheduleId) {
      const { data: existing, error } = await supabaseAdmin
        .from("schedule")
        .select("id, property_id, employee_id")
        .eq("id", scheduleId)
        .maybeSingle();

      if (error) throw error;

      if (
        !existing ||
        !team.propertyIds.includes(Number(existing.property_id)) ||
        !team.employeeIds.includes(Number(existing.employee_id))
      ) {
        return NextResponse.json(
          { success: false, error: "Cleaning not found for your team." },
          { status: 404 }
        );
      }
    }

    const propertyId = validId(body.property_id);
    const cleaningDate = validText(body.cleaning_date);
    const serviceType = validText(body.service_type);
    const billingType = validText(body.billing_type);

    if (!propertyId || !cleaningDate) {
      return NextResponse.json(
        { success: false, error: "Property and date are required." },
        { status: 400 }
      );
    }

    if (!SERVICE_TYPES.includes(serviceType)) {
      return NextResponse.json(
        { success: false, error: "Select a valid cleaning service." },
        { status: 400 }
      );
    }

    if (!BILLING_TYPES.includes(billingType)) {
      return NextResponse.json(
        { success: false, error: "Select a valid billing type." },
        { status: 400 }
      );
    }

    const allowedStatuses = ["Scheduled", "Completed", "Cancelled"];
    const requestedStatus = validText(body.status);
    const status =
      action === "update" && allowedStatuses.includes(requestedStatus)
        ? requestedStatus
        : "Scheduled";

    let normalizedAssignments: AssignmentInput[] = [];
    let primaryCleanerId: number;
    let cleanerPay: number;
    let companyCharge: number;
    let cleanerCount = 1;
    let totalHours: number | null = null;
    let hourlyRate: number | null = null;

    if (billingType === "hourly") {
      if (!Array.isArray(body.assignments) || !body.assignments.length) {
        return NextResponse.json(
          { success: false, error: "Add at least one cleaner." },
          { status: 400 }
        );
      }

      normalizedAssignments = body.assignments.map((item: any) => ({
        employee_id: Number(item.employee_id),
        hours_worked: Number(item.hours_worked),
        hourly_pay_rate: Number(item.hourly_pay_rate),
      }));

      const ids = normalizedAssignments.map((item) => item.employee_id);

      if (
        new Set(ids).size !== ids.length ||
        normalizedAssignments.some(
          (item) =>
            !validId(item.employee_id) ||
            !Number.isFinite(item.hours_worked) ||
            item.hours_worked <= 0 ||
            !Number.isFinite(item.hourly_pay_rate) ||
            item.hourly_pay_rate < 0
        )
      ) {
        return NextResponse.json(
          { success: false, error: "Check each cleaner's hours and pay rate." },
          { status: 400 }
        );
      }

      primaryCleanerId = normalizedAssignments[0].employee_id;

      const clientRate = validAmount(body.hourly_rate);

      if (clientRate === null || clientRate <= 0) {
        return NextResponse.json(
          { success: false, error: "Enter a valid client hourly rate." },
          { status: 400 }
        );
      }

      totalHours = normalizedAssignments.reduce(
        (total, item) => total + item.hours_worked,
        0
      );

      cleanerPay = normalizedAssignments.reduce(
        (total, item) =>
          total + item.hours_worked * item.hourly_pay_rate,
        0
      );

      hourlyRate = clientRate;
      companyCharge = totalHours * clientRate;
      cleanerCount = normalizedAssignments.length;
    } else {
      const employeeId = validId(body.employee_id);

      if (!employeeId) {
        return NextResponse.json(
          { success: false, error: "Select a cleaner." },
          { status: 400 }
        );
      }

      primaryCleanerId = employeeId;

      const customPrice =
        billingType === "custom" ? validAmount(body.custom_company_charge) : null;

      if (billingType === "custom" && customPrice === null) {
        return NextResponse.json(
          { success: false, error: "Enter a valid custom price." },
          { status: 400 }
        );
      }

      const validation = await validateAssignments(
        teamId,
        propertyId,
        [employeeId]
      );

      if (validation.error || !validation.property) {
        return NextResponse.json(
          { success: false, error: validation.error },
          { status: 403 }
        );
      }

      cleanerPay = Number(validation.property.cleaner_price) || 0;
      companyCharge =
        billingType === "custom"
          ? customPrice!
          : Number(validation.property.company_price) || 0;
    }

    const employeeIds =
      billingType === "hourly"
        ? normalizedAssignments.map((item) => item.employee_id)
        : [primaryCleanerId];

    const validation = await validateAssignments(
      teamId,
      propertyId,
      employeeIds
    );

    if (validation.error || !validation.property) {
      return NextResponse.json(
        { success: false, error: validation.error },
        { status: 403 }
      );
    }

    if (billingType !== "hourly") {
      cleanerPay = Number(validation.property.cleaner_price) || 0;
      if (billingType === "flat_rate") {
        companyCharge = Number(validation.property.company_price) || 0;
      }
    }

    const scheduleData = {
      property_id: propertyId,
      employee_id: primaryCleanerId,
      cleaning_date: cleaningDate,
      checkout_time: validText(body.checkout_time) || null,
      checkin_time: validText(body.checkin_time) || null,
      notes: validText(body.notes),
      status,
      service_type: serviceType,
      billing_type: billingType,
      cleaner_count: cleanerCount,
      hours_worked: totalHours,
      hourly_rate: hourlyRate,
      cleaner_pay: Number(cleanerPay.toFixed(2)),
      company_charge: Number(companyCharge.toFixed(2)),
    };

    let savedSchedule: any;

    if (action === "create") {
      const { data, error } = await supabaseAdmin
        .from("schedule")
        .insert(scheduleData)
        .select()
        .single();

      if (error) throw error;
      savedSchedule = data;
    } else {
      const { data, error } = await supabaseAdmin
        .from("schedule")
        .update(scheduleData)
        .eq("id", scheduleId!)
        .select()
        .single();

      if (error) throw error;
      savedSchedule = data;
    }

    try {
      await saveHourlyAssignments(
        savedSchedule.id,
        billingType === "hourly" ? normalizedAssignments : []
      );
    } catch (assignmentError) {
      if (action === "create") {
        await supabaseAdmin
          .from("schedule")
          .delete()
          .eq("id", savedSchedule.id);
      }
      throw assignmentError;
    }

    const result = await getScheduleWithAssignments(savedSchedule);

    return NextResponse.json({
      success: true,
      schedule: result,
    });
  } catch (error) {
    console.error("Team schedule error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to process team cleaning.",
      },
      { status: 500 }
    );
  }
}
