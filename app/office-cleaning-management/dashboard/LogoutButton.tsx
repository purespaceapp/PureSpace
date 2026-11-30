
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Loader2 } from "lucide-react";

export default function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    if (loading) return;

    setLoading(true);

    try {
      const response = await fetch(
        "/api/office-cleaning-admin-auth/logout",
        {
          method: "POST",
        }
      );

      if (!response.ok) {
        throw new Error("Unable to close session.");
      }

      router.replace("/office-cleaning-management");
      router.refresh();
    } catch (error) {
      console.error("Office Cleaning logout error:", error);
      setLoading(false);
      alert("We couldn't close your session. Please try again.");
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-[#708197] transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? (
        <Loader2 className="h-[18px] w-[18px] animate-spin" />
      ) : (
        <LogOut className="h-[18px] w-[18px]" />
      )}

      {loading ? "Signing out..." : "Sign out"}
    </button>
  );
}
