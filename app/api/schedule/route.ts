import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { CleanerUnavailableError, requireAssignableCleaners } from "@/lib/active-cleaners-server";
import { retainsCompletedHistory } from "@/lib/employee-status";
import {
  requireOfficeOrTeamSession,
  requireOwnerSession,
  requireCleanerSession,
} from "@/lib/auth/authorization";

type AssignmentInput = {
  employee_id: number;
  hours_worked: number;
  hourly_pay_rate: number;
};

type ScheduleViewer = "management" | "owner" | "cleaner";

function uniqueIds(values: unknown[]): number[] {
  return [
    ...new Set(
      values
        .map(Number)
        .filter((id) => Number.isSafeInteger(id) && id > 0)
    ),
  ];
}

async function getOwnerPropertyIds(ownerId: number) {
  const { data, error } = await supabaseAdmin
    .from("properties")
    .select("id")
    .eq("owner_id", ownerId);

  if (error) throw error;

  return (data ?? []).map((property) => Number(property.id));
}

async function getScheduleAssignments(scheduleIds: number[]) {
  if (!scheduleIds.length) return [];

  const { data, error } = await supabaseAdmin
    .from("schedule_assignments")
    .select(
      "id, schedule_id, employee_id, hours_worked, hourly_pay_rate, cleaner_pay"
    )
    .in("schedule_id", scheduleIds)
    .order("id");

  if (error) throw error;

  const assignments = data ?? [];
  const employeeIds = uniqueIds(
    assignments.map((item) => item.employee_id)
  );

  let employees: any[] = [];

  if (employeeIds.length) {
    const { data: employeeData, error: employeeError } =
      await supabaseAdmin
        .from("employees")
        .select("id, name")
        .in("id", employeeIds);

    if (employeeError) throw employeeError;

    employees = employeeData ?? [];
  }

  return assignments.map((assignment) => {
    const employee = employees.find(
      (item) =>
        Number(item.id) === Number(assignment.employee_id)
    );

    return {
      ...assignment,
      employee: employee
        ? {
            id: employee.id,
            name: employee.name,
          }
        : null,
      employee_name: employee?.name ?? "",
    };
  });
}

async function attachAssignments(
  schedules: any[],
  viewer: ScheduleViewer = "management",
  employeeId?: number
) {
  if (!schedules.length) return schedules;

  const scheduleIds = uniqueIds(
    schedules.map((schedule) => schedule.id)
  );

  const allAssignments =
    await getScheduleAssignments(scheduleIds);

  return schedules.map((schedule) => {
    const scheduleAssignments = allAssignments.filter(
      (assignment) =>
        Number(assignment.schedule_id) ===
        Number(schedule.id)
    );

    // OWNER: staffing and hours only.
    // No cleaner names, IDs, hourly pay rates or cleaner payments.
    if (viewer === "owner") {
      const ownerAssignments = scheduleAssignments.map(
        (assignment) => ({
          schedule_id: assignment.schedule_id,
          hours_worked: assignment.hours_worked,
        })
      );

      const {
        cleaner_pay: _cleanerPay,
        employees: _employees,
        ...ownerSchedule
      } = schedule;

      return {
        ...ownerSchedule,
        assignments: ownerAssignments,
        schedule_assignments: ownerAssignments,
        cleaner_count:
          scheduleAssignments.length ||
          schedule.cleaner_count ||
          0,
        total_hours_worked:
          scheduleAssignments.length > 0
            ? scheduleAssignments.reduce(
                (total, assignment) =>
                  total +
                  Number(assignment.hours_worked || 0),
                0
              )
            : schedule.hours_worked ?? null,
      };
    }

    // CLEANER: only their own assignment and payment.
    if (viewer === "cleaner") {
      const ownAssignment = scheduleAssignments.find(
        (assignment) =>
          Number(assignment.employee_id) ===
          Number(employeeId)
      );

      const isLegacyPrimary =
        Number(schedule.employee_id) ===
        Number(employeeId);

      if (!ownAssignment && !isLegacyPrimary) {
        const {
          company_charge: _companyCharge,
          hourly_rate: _ownerHourlyRate,
          cleaner_pay: _cleanerPay,
          employees: _employees,
          ...safeSchedule
        } = schedule;

        return {
          ...safeSchedule,
          cleaner_pay: null,
          assignments: [],
          schedule_assignments: [],
        };
      }

      const ownAssignments = ownAssignment
        ? [ownAssignment]
        : [];

      const {
        company_charge: _companyCharge,
        hourly_rate: _ownerHourlyRate,
        employees: _employees,
        ...cleanerSchedule
      } = schedule;

      return {
        ...cleanerSchedule,
        cleaner_pay:
          ownAssignment?.cleaner_pay ??
          schedule.cleaner_pay,
        hours_worked:
          ownAssignment?.hours_worked ??
          schedule.hours_worked,
        hourly_pay_rate:
          ownAssignment?.hourly_pay_rate ?? null,
        assignments: ownAssignments,
        schedule_assignments: ownAssignments,
      };
    }

    // OFFICE / TEAM: full assignment information.
    return {
      ...schedule,
      assignments: scheduleAssignments,
      schedule_assignments: scheduleAssignments,
    };
  });
}

async function getCleanerSchedules(employeeId: number) {
  const [
    { data: legacySchedules, error: legacyError },
    { data: assignmentRows, error: assignmentError },
  ] = await Promise.all([
    supabaseAdmin
      .from("schedule")
      .select("*")
      .eq("employee_id", employeeId),

    supabaseAdmin
      .from("schedule_assignments")
      .select("schedule_id")
      .eq("employee_id", employeeId),
  ]);

  if (legacyError) throw legacyError;
  if (assignmentError) throw assignmentError;

  const scheduleIds = uniqueIds([
    ...(legacySchedules ?? []).map((item) => item.id),
    ...(assignmentRows ?? []).map(
      (item) => item.schedule_id
    ),
  ]);

  if (!scheduleIds.length) return [];

  const { data, error } = await supabaseAdmin
    .from("schedule")
    .select("*")
    .in("id", scheduleIds)
    .order("cleaning_date", { ascending: true });

  if (error) throw error;

  return attachAssignments(
    data ?? [],
    "cleaner",
    employeeId
  );
}

async function canAccessSchedule(
  scheduleId: number,
  role: "owner" | "cleaner",
  userId: number
) {
  const { data: schedule, error } = await supabaseAdmin
    .from("schedule")
    .select("id, property_id, employee_id")
    .eq("id", scheduleId)
    .maybeSingle();

  if (error) throw error;
  if (!schedule) return false;

  if (role === "cleaner") {
    if (Number(schedule.employee_id) === userId) {
      return true;
    }

    const {
      data: assignment,
      error: assignmentError,
    } = await supabaseAdmin
      .from("schedule_assignments")
      .select("id")
      .eq("schedule_id", scheduleId)
      .eq("employee_id", userId)
      .maybeSingle();

    if (assignmentError) throw assignmentError;

    return Boolean(assignment);
  }

  const { data: property, error: propertyError } =
    await supabaseAdmin
      .from("properties")
      .select("id")
      .eq("id", schedule.property_id)
      .eq("owner_id", userId)
      .maybeSingle();

  if (propertyError) throw propertyError;

  return Boolean(property);
}

function normalizeAssignments(input: AssignmentInput[]) {
  const normalized = input.map((assignment) => ({
    employee_id: Number(assignment.employee_id),
    hours_worked: Number(assignment.hours_worked),
    hourly_pay_rate: Number(
      assignment.hourly_pay_rate
    ),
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
    throw new Error(
      "Invalid cleaner assignment details"
    );
  }

  const employeeIds = normalized.map(
    (item) => item.employee_id
  );

  if (
    new Set(employeeIds).size !== employeeIds.length
  ) {
    throw new Error(
      "A cleaner can only be assigned once per schedule"
    );
  }

  return normalized;
}

type ExistingSchedule = {
  employee_id?: number | null;
  property_id?: number | null;
  cleaning_date?: string | null;
  status?: string | null;
};

function assignedIds(schedule: ExistingSchedule, assignments: { employee_id: number }[]) {
  return [
    ...(schedule.employee_id == null ? [] : [Number(schedule.employee_id)]),
    ...assignments.map(item => Number(item.employee_id)),
  ];
}

async function validateScheduleCleaners(
  next: ExistingSchedule,
  assignments: AssignmentInput[] | undefined,
  scheduleId?: number
) {
  if (scheduleId === undefined) {
    await requireAssignableCleaners(assignedIds(next, assignments ?? []));
    return;
  }

  const [{ data: previous, error: scheduleError }, { data: existing, error: assignmentError }] =
    await Promise.all([
      supabaseAdmin.from("schedule").select("employee_id,property_id,cleaning_date,status").eq("id", scheduleId).single(),
      supabaseAdmin.from("schedule_assignments").select("employee_id").eq("schedule_id", scheduleId),
    ]);
  if (scheduleError) throw scheduleError;
  if (assignmentError) throw assignmentError;

  const priorIds = assignedIds(previous, existing ?? []);
  const nextIds = assignedIds({ ...previous, ...next }, assignments ?? existing ?? []);
  const allowedHistoricalIds = retainsCompletedHistory(previous, next) ? priorIds : [];
  await requireAssignableCleaners(nextIds.filter(id => !allowedHistoricalIds.includes(id)));
}

async function saveAssignments(scheduleId: number, normalized: AssignmentInput[]) {
  const { error: deleteError } = await supabaseAdmin
    .from("schedule_assignments")
    .delete()
    .eq("schedule_id", scheduleId);

  if (deleteError) throw deleteError;

  if (!normalized.length) return;

  const rows = normalized.map((item) => ({
    schedule_id: scheduleId,
    employee_id: item.employee_id,
    hours_worked: item.hours_worked,
    hourly_pay_rate: item.hourly_pay_rate,
  }));

  const { error: insertError } = await supabaseAdmin
    .from("schedule_assignments")
    .insert(rows);

  if (insertError) throw insertError;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action } = body;

    // ---------------------------------------------------------
    // LIST
    // ---------------------------------------------------------
    if (action === "list") {
      const managementSession =
        await requireOfficeOrTeamSession();

      if (managementSession) {
        const { data, error } = await supabaseAdmin
          .from("schedule")
          .select("*")
          .order("cleaning_date");

        if (error) throw error;

        return NextResponse.json({
          success: true,
          data: await attachAssignments(
            data ?? [],
            "management"
          ),
        });
      }

      const ownerSession =
        await requireOwnerSession();

      if (ownerSession) {
        const propertyIds =
          await getOwnerPropertyIds(
            ownerSession.ownerId
          );

        if (!propertyIds.length) {
          return NextResponse.json({
            success: true,
            data: [],
          });
        }

        const { data, error } = await supabaseAdmin
          .from("schedule")
          .select("*")
          .in("property_id", propertyIds)
          .order("cleaning_date");

        if (error) throw error;

        return NextResponse.json({
          success: true,
          data: await attachAssignments(
            data ?? [],
            "owner"
          ),
        });
      }

      const cleanerSession =
        await requireCleanerSession();

      if (cleanerSession) {
        return NextResponse.json({
          success: true,
          data: await getCleanerSchedules(
            cleanerSession.employeeId
          ),
        });
      }

      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized",
        },
        { status: 401 }
      );
    }

    // ---------------------------------------------------------
    // BY PROPERTY
    // ---------------------------------------------------------
    if (action === "by-property") {
      const propertyId = Number(body.propertyId);

      if (
        !Number.isSafeInteger(propertyId) ||
        propertyId <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Invalid property ID",
          },
          { status: 400 }
        );
      }

      const managementSession =
        await requireOfficeOrTeamSession();

      if (!managementSession) {
        const ownerSession =
          await requireOwnerSession();

        if (!ownerSession) {
          return NextResponse.json(
            {
              success: false,
              error: "Unauthorized",
            },
            { status: 401 }
          );
        }

        const {
          data: property,
          error: propertyError,
        } = await supabaseAdmin
          .from("properties")
          .select("id")
          .eq("id", propertyId)
          .eq("owner_id", ownerSession.ownerId)
          .maybeSingle();

        if (propertyError) throw propertyError;

        if (!property) {
          return NextResponse.json(
            {
              success: false,
              error: "Property not found",
            },
            { status: 403 }
          );
        }
      }

      const { data, error } = await supabaseAdmin
        .from("schedule")
        .select("*")
        .eq("property_id", propertyId)
        .order("cleaning_date", {
          ascending: true,
        });

      if (error) throw error;

      return NextResponse.json({
        success: true,
        data: await attachAssignments(
          data ?? [],
          managementSession
            ? "management"
            : "owner"
        ),
      });
    }

    // ---------------------------------------------------------
    // CREATE
    // ---------------------------------------------------------
    if (action === "create") {
      const session =
        await requireOfficeOrTeamSession();

      if (!session) {
        return NextResponse.json(
          {
            success: false,
            error: "Unauthorized",
          },
          { status: 401 }
        );
      }

      const assignments = Array.isArray(body.assignments)
        ? normalizeAssignments(body.assignments)
        : undefined;
      await validateScheduleCleaners(body.schedule, assignments);
      
      const { data, error } = await supabaseAdmin
        .from("schedule")
        .insert([body.schedule])
        .select()
        .single();

      if (error) throw error;

      if (assignments !== undefined) {
        try {
          await saveAssignments(data.id, assignments);
        } catch (assignmentError) {
          await supabaseAdmin
            .from("schedule")
            .delete()
            .eq("id", data.id);

          throw assignmentError;
        }
      }

      const [result] = await attachAssignments(
        [data],
        "management"
      );

      return NextResponse.json({
        success: true,
        data: result,
      });
    }

    // ---------------------------------------------------------
    // UPDATE
    // ---------------------------------------------------------
    if (action === "update") {
      const session =
        await requireOfficeOrTeamSession();

      if (!session) {
        return NextResponse.json(
          {
            success: false,
            error: "Unauthorized",
          },
          { status: 401 }
        );
      }

      const assignments = Array.isArray(body.assignments)
        ? normalizeAssignments(body.assignments)
        : undefined;
      await validateScheduleCleaners(body.schedule, assignments, Number(body.id));
      
      const { data, error } = await supabaseAdmin
        .from("schedule")
        .update(body.schedule)
        .eq("id", Number(body.id))
        .select()
        .single();

      if (error) throw error;

      if (assignments !== undefined) {
        await saveAssignments(data.id, assignments);
      }

      const [result] = await attachAssignments(
        [data],
        "management"
      );

      return NextResponse.json({
        success: true,
        data: result,
      });
    }

    // ---------------------------------------------------------
    // DELETE
    // ---------------------------------------------------------
    if (action === "delete") {
      const session =
        await requireOfficeOrTeamSession();

      if (!session) {
        return NextResponse.json(
          {
            success: false,
            error: "Unauthorized",
          },
          { status: 401 }
        );
      }

      const { error } = await supabaseAdmin
        .from("schedule")
        .delete()
        .eq("id", Number(body.id));

      if (error) throw error;

      return NextResponse.json({
        success: true,
      });
    }

    // ---------------------------------------------------------
    // COMPLETE
    // ---------------------------------------------------------
    if (action === "complete") {
      const session =
        await requireOfficeOrTeamSession();

      if (!session) {
        return NextResponse.json(
          {
            success: false,
            error: "Unauthorized",
          },
          { status: 401 }
        );
      }

      const ids = Array.isArray(body.ids)
        ? uniqueIds(body.ids)
        : [];

      if (!ids.length) {
        return NextResponse.json(
          {
            success: false,
            error: "No schedule IDs provided",
          },
          { status: 400 }
        );
      }

      const {
        data: schedules,
        error: readError,
      } = await supabaseAdmin
        .from("schedule")
        .select("*")
        .in("id", ids);

      if (readError) throw readError;

      const { error: updateError } =
        await supabaseAdmin
          .from("schedule")
          .update({ status: "Completed" })
          .in("id", ids);

      if (updateError) throw updateError;

      for (const schedule of schedules ?? []) {
        const { data: reservation } =
          await supabaseAdmin
            .from("reservations")
            .select("*")
            .eq("property_id", schedule.property_id)
            .eq(
              "check_out",
              schedule.cleaning_date
            )
            .maybeSingle();

        if (reservation) {
          const { error: reservationError } =
            await supabaseAdmin
              .from("reservations")
              .update({
                cleaning_status: "Completed",
                updated_at: new Date().toISOString(),
              })
              .eq("id", reservation.id);

          if (reservationError) {
            throw reservationError;
          }
        }
      }

      return NextResponse.json({
        success: true,
      });
    }

    // ---------------------------------------------------------
    // REASSIGN
    // ---------------------------------------------------------
    if (action === "reassign") {
      const session =
        await requireOfficeOrTeamSession();

      if (!session) {
        return NextResponse.json(
          {
            success: false,
            error: "Unauthorized",
          },
          { status: 401 }
        );
      }

      const ids = Array.isArray(body.ids)
        ? uniqueIds(body.ids)
        : [];

      if (!ids.length || !body.employeeId) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Missing schedule IDs or employee ID",
          },
          { status: 400 }
        );
      }

      await requireAssignableCleaners([Number(body.employeeId)]);
      // Bulk reassignment only updates the legacy primary cleaner. For
      // individual assignment rows, use Edit Cleaning to save the whole team.
      const { data: multiRows, error: lookupError } = await supabaseAdmin
        .from("schedule_assignments").select("id").in("schedule_id", ids).limit(1);
      if (lookupError) throw lookupError;
      if (multiRows?.length) {
        return NextResponse.json({
          success: false,
          error: "Use Edit Cleaning to reassign jobs with individual cleaner assignments."
        }, { status: 409 });
      }

      const { error } = await supabaseAdmin
        .from("schedule")
        .update({
          employee_id: Number(body.employeeId),
        })
        .in("id", ids);

      if (error) throw error;

      return NextResponse.json({
        success: true,
      });
    }

    // ---------------------------------------------------------
    // BY DATE
    // ---------------------------------------------------------
    if (action === "by-date") {
      const managementSession =
        await requireOfficeOrTeamSession();

      let data: any[] = [];

      if (managementSession) {
        const {
          data: schedules,
          error,
        } = await supabaseAdmin
          .from("schedule")
          .select("*")
          .eq("cleaning_date", body.date)
          .order("employee_id");

        if (error) throw error;

        data = schedules ?? [];
      } else {
        const cleanerSession =
          await requireCleanerSession();

        if (!cleanerSession) {
          return NextResponse.json(
            {
              success: false,
              error: "Unauthorized",
            },
            { status: 401 }
          );
        }

        data = (
          await getCleanerSchedules(
            cleanerSession.employeeId
          )
        ).filter(
          (schedule) =>
            schedule.cleaning_date === body.date
        );
      }

      return NextResponse.json({
        success: true,
        data: managementSession
          ? await attachAssignments(
              data,
              "management"
            )
          : data,
      });
    }

    // ---------------------------------------------------------
    // COMPLETED BY OWNER
    // ---------------------------------------------------------
    if (action === "completed-by-owner") {
      const managementSession =
        await requireOfficeOrTeamSession();

      let ownerId: number;

      if (managementSession) {
        ownerId = Number(body.ownerId);
      } else {
        const ownerSession =
          await requireOwnerSession();

        if (!ownerSession) {
          return NextResponse.json(
            {
              success: false,
              error: "Unauthorized",
            },
            { status: 401 }
          );
        }

        ownerId = ownerSession.ownerId;
      }

      if (
        !Number.isSafeInteger(ownerId) ||
        ownerId <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Invalid owner ID",
          },
          { status: 400 }
        );
      }

      const propertyIds =
        await getOwnerPropertyIds(ownerId);

      if (!propertyIds.length) {
        return NextResponse.json({
          success: true,
          data: [],
        });
      }

      const { data, error } = await supabaseAdmin
        .from("schedule")
        .select(`
          *,
          properties!inner(
            id,
            name,
            address,
            company_price,
            owner_id
          )
        `)
        .eq("status", "Completed")
        .in("property_id", propertyIds)
        .order("cleaning_date", {
          ascending: false,
        });

      if (error) throw error;

      return NextResponse.json({
        success: true,
        data: await attachAssignments(
          data ?? [],
          managementSession
            ? "management"
            : "owner"
        ),
      });
    }

    // ---------------------------------------------------------
    // COMPLETED BY PROPERTY
    // ---------------------------------------------------------
    if (action === "completed-by-property") {
      const propertyId = Number(body.propertyId);

      if (
        !Number.isSafeInteger(propertyId) ||
        propertyId <= 0
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Invalid property ID",
          },
          { status: 400 }
        );
      }

      const managementSession =
        await requireOfficeOrTeamSession();

      if (!managementSession) {
        const ownerSession =
          await requireOwnerSession();

        if (!ownerSession) {
          return NextResponse.json(
            {
              success: false,
              error: "Unauthorized",
            },
            { status: 401 }
          );
        }

        const {
          data: property,
          error: propertyError,
        } = await supabaseAdmin
          .from("properties")
          .select("id")
          .eq("id", propertyId)
          .eq("owner_id", ownerSession.ownerId)
          .maybeSingle();

        if (propertyError) throw propertyError;

        if (!property) {
          return NextResponse.json(
            {
              success: false,
              error: "Property not found",
            },
            { status: 403 }
          );
        }
      }

      const { data, error } = await supabaseAdmin
        .from("schedule")
        .select("*")
        .eq("property_id", propertyId)
        .eq("status", "Completed")
        .order("cleaning_date", {
          ascending: false,
        });

      if (error) throw error;

      return NextResponse.json({
        success: true,
        data: await attachAssignments(
          data ?? [],
          managementSession
            ? "management"
            : "owner"
        ),
      });
    }

    // ---------------------------------------------------------
    // EXTRAS
    // ---------------------------------------------------------
    if (action === "extras") {
      const scheduleId = Number(body.scheduleId);

      const managementSession =
        await requireOfficeOrTeamSession();

      if (!managementSession) {
        const ownerSession =
          await requireOwnerSession();

        if (ownerSession) {
          const allowed = await canAccessSchedule(
            scheduleId,
            "owner",
            ownerSession.ownerId
          );

          if (!allowed) {
            return NextResponse.json(
              {
                success: false,
                error: "Forbidden",
              },
              { status: 403 }
            );
          }
        } else {
          const cleanerSession =
            await requireCleanerSession();

          if (!cleanerSession) {
            return NextResponse.json(
              {
                success: false,
                error: "Unauthorized",
              },
              { status: 401 }
            );
          }

          const allowed = await canAccessSchedule(
            scheduleId,
            "cleaner",
            cleanerSession.employeeId
          );

          if (!allowed) {
            return NextResponse.json(
              {
                success: false,
                error: "Forbidden",
              },
              { status: 403 }
            );
          }
        }
      }

      const { data, error } = await supabaseAdmin
        .from("schedule_extras")
        .select(`
          quantity,
          extras (
            id,
            name,
            owner_price
          )
        `)
        .eq("schedule_id", scheduleId);

      if (error) throw error;

      return NextResponse.json({
        success: true,
        data: data ?? [],
      });
    }

    // ---------------------------------------------------------
    // BY RESERVATION
    // ---------------------------------------------------------
    if (action === "by-reservation") {
      const managementSession =
        await requireOfficeOrTeamSession();

      const ownerSession = managementSession
        ? null
        : await requireOwnerSession();

      const cleanerSession =
        managementSession || ownerSession
          ? null
          : await requireCleanerSession();

      if (
        !managementSession &&
        !ownerSession &&
        !cleanerSession
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Unauthorized",
          },
          { status: 401 }
        );
      }

      const { data, error } = await supabaseAdmin
        .from("schedule")
        .select(`
          *,
          employees(
            id,
            name
          )
        `)
        .eq("reservation_id", body.reservationId)
        .maybeSingle();

      if (error) throw error;

      if (data && ownerSession) {
        const allowed = await canAccessSchedule(
          Number(data.id),
          "owner",
          ownerSession.ownerId
        );

        if (!allowed) {
          return NextResponse.json(
            {
              success: false,
              error: "Forbidden",
            },
            { status: 403 }
          );
        }
      }

      if (data && cleanerSession) {
        const allowed = await canAccessSchedule(
          Number(data.id),
          "cleaner",
          cleanerSession.employeeId
        );

        if (!allowed) {
          return NextResponse.json(
            {
              success: false,
              error: "Forbidden",
            },
            { status: 403 }
          );
        }
      }

      const viewer: ScheduleViewer =
        managementSession
          ? "management"
          : ownerSession
            ? "owner"
            : "cleaner";

      const [result] = data
        ? await attachAssignments(
            [data],
            viewer,
            cleanerSession?.employeeId
          )
        : [];

      return NextResponse.json({
        success: true,
        data: result ?? null,
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: "Invalid action",
      },
      { status: 400 }
    );
  } catch (error: any) {
    if (error instanceof CleanerUnavailableError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 409 });
    }
    console.error("Schedule API error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          process.env.NODE_ENV === "development"
            ? error?.message || "Schedule API error"
            : "Schedule API error",
      },
      { status: 500 }
    );
  }
}