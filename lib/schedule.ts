
async function scheduleRequest(
  action: string,
  body: Record<string, any> = {}
) {
  const response = await fetch("/api/schedule", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      action,
      ...body,
    }),
  });

  if (!response.ok) {
    throw new Error("Schedule request failed");
  }

  const result = await response.json();

  if (!result.success) {
    throw new Error(result.error || "Schedule request failed");
  }

  return result.data;
}

export type ScheduleAssignmentInput = {
  employee_id: number;
  hours_worked: number;
  hourly_pay_rate: number;
};

export type ScheduleInput = {
  property_id: number;
  employee_id: number;
  cleaning_date: string;
  cleaner_pay: number;
  company_charge: number;
  status: string;
  notes: string;
  checkout_time: string;
  checkin_time: string;
  service_type?: string;
  billing_type?: string;
  cleaner_count?: number;
  hours_worked?: number | null;
  hourly_rate?: number | null;
};

export async function getSchedules() {
  return (
    (await scheduleRequest("list")) ?? []
  );
}

export async function getSchedulesByProperty(
  propertyId: number
) {
  return (
    (await scheduleRequest("by-property", {
      propertyId,
    })) ?? []
  );
}

export async function saveSchedule(
  schedule: ScheduleInput,
  assignments?: ScheduleAssignmentInput[]
) {
  return await scheduleRequest("create", {
    schedule,
    ...(assignments !== undefined ? { assignments } : {}),
  });
}

export async function updateSchedule(
  id: number,
  schedule: ScheduleInput,
  assignments?: ScheduleAssignmentInput[]
) {
  return await scheduleRequest("update", {
    id,
    schedule,
    ...(assignments !== undefined ? { assignments } : {}),
  });
}

export async function deleteSchedule(id: number) {
  await scheduleRequest("delete", {
    id,
  });
}

export async function completeSchedules(
  ids: number[]
) {
  await scheduleRequest("complete", {
    ids,
  });
}

export async function reassignSchedules(
  ids: number[],
  employeeId: number
) {
  await scheduleRequest("reassign", {
    ids,
    employeeId,
  });
}

export async function getSchedulesByDate(
  date: string
) {
  return (
    (await scheduleRequest("by-date", {
      date,
    })) ?? []
  );
}

export async function getCompletedSchedulesByOwner(
  ownerId: number
) {
  return (
    (await scheduleRequest("completed-by-owner", {
      ownerId,
    })) ?? []
  );
}

export async function getCompletedSchedulesByProperty(
  propertyId: number
) {
  return (
    (await scheduleRequest("completed-by-property", {
      propertyId,
    })) ?? []
  );
}

export async function getScheduleExtras(
  scheduleId: number
) {
  return (
    (await scheduleRequest("extras", {
      scheduleId,
    })) ?? []
  );
}

export async function getScheduleByReservation(
  reservationId: string
) {
  return await scheduleRequest("by-reservation", {
    reservationId,
  });
}
