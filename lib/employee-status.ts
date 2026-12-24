// Preserve compatibility with older employees whose status is null.
export function isActiveCleaner(employee: { status?: string | null }): boolean {
  return employee.status !== "Inactive";
}

export function unavailableCleanerIds(
  ids: number[],
  employees: { id: number | string; status?: string | null }[]
): number[] {
  const available = new Set(employees.filter(isActiveCleaner).map(employee => Number(employee.id)));
  return [...new Set(ids)].filter(id => !Number.isSafeInteger(id) || id <= 0 || !available.has(id));
}

// A completed cleaning can retain its original cleaner for history only.
// It must not be reopened, moved to another property, or moved to another date.
export function retainsCompletedHistory(
  previous: { status?: string | null; cleaning_date?: string | null; property_id?: number | string | null },
  update: { status?: string | null; cleaning_date?: string | null; property_id?: number | string | null }
): boolean {
  return previous.status === "Completed" &&
    (update.status === undefined || update.status === previous.status) &&
    (update.cleaning_date === undefined || update.cleaning_date === previous.cleaning_date) &&
    (update.property_id === undefined || String(update.property_id) === String(previous.property_id));
}
