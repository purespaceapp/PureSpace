import "server-only";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { unavailableCleanerIds } from "@/lib/employee-status";

export class CleanerUnavailableError extends Error {}

export async function requireAssignableCleaners(ids: number[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return;
  if (unique.some(id => !Number.isSafeInteger(id) || id <= 0)) {
    throw new CleanerUnavailableError("Select a valid cleaner.");
  }
  const { data, error } = await supabaseAdmin
    .from("employees")
    .select("id, status")
    .in("id", unique);
  if (error) throw error;
  if (unavailableCleanerIds(unique, data ?? []).length) {
    throw new CleanerUnavailableError("One or more cleaners are archived or unavailable. Select an active cleaner.");
  }
}
