
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type OfficeClient = {
  id: string;
  email: string;
  contactName: string;
  companyName: string | null;
};

const sections = [
  {
    title: "Dashboard",
    description: "Your office cleaning overview and activity.",
    icon: "▦",
  },
  {
    title: "Cleaning Schedule",
    description: "View your upcoming cleaning services.",
    icon: "◷",
  },
  {
    title: "Inventory",
    description: "Review supplies and cleaning materials.",
    icon: "▤",
  },
  {
    title: "Invoices",
    description: "Access your invoices and payment information.",
    icon: "＄",
  },
  {
    title: "Cleaning Reports",
    description: "Review completed services and reports.",
    icon: "☷",
  },
  {
    title: "Account",
    description: "View your company and account information.",
    icon: "○",
  },
];

export default function OfficeClientPage() {
  const router = useRouter();

  const [client, setClient] = useState<OfficeClient | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadClient() {
      try {
        const response = await fetch(
          "/api/office-client-auth/me",
          {
            method: "GET",
            cache: "no-store",
          }
        );

        if (!response.ok) {
          router.replace("/office-client-login");
          return;
        }

        const result = await response.json();

        if (active && result.authenticated && result.client) {
          setClient(result.client);
        } else if (active) {
          router.replace("/office-client-login");
        }
      } catch {
        router.replace("/office-client-login");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadClient();

    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    setLoggingOut(true);

    try {
      await fetch("/api/office-client-auth/logout", {
        method: "POST",
      });
    } finally {
      router.replace("/office-client-login");
      router.refresh();
    }
  }

  if (loading || !client) {
    return (
      <main className="min-h-screen bg-[#F7F8FA] flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-gray-200 border-t-[#172B4D] rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm text-gray-500">
            Loading your office portal...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F7F8FA]">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#172B4D]">
              PURESPACE
            </h1>
            <p className="text-[10px] tracking-[0.2em] text-gray-500 mt-1">
              OFFICE CLEANING PORTAL
            </p>
          </div>

          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="text-sm font-medium text-gray-600 hover:text-[#172B4D] disabled:opacity-50"
          >
            {loggingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-10">
        <section className="mb-10">
          <p className="text-sm text-gray-500 mb-2">
            CLIENT PORTAL
          </p>

          <h2 className="text-3xl font-semibold text-[#172B4D]">
            Welcome, {client.contactName}
          </h2>

          <p className="text-gray-500 mt-2">
            {client.companyName || "Office Cleaning Client"}
          </p>

          <p className="text-sm text-gray-400 mt-1">
            {client.email}
          </p>
        </section>

        <section>
          <div className="mb-5">
            <h3 className="text-lg font-semibold text-gray-900">
              Your workspace
            </h3>

            <p className="text-sm text-gray-500 mt-1">
              Manage and review your office cleaning services.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {sections.map((section) => (
              <div
                key={section.title}
                className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm"
              >
                <div className="w-11 h-11 rounded-xl bg-[#F0F3F8] flex items-center justify-center text-xl text-[#172B4D] mb-5">
                  {section.icon}
                </div>

                <h4 className="font-semibold text-gray-900">
                  {section.title}
                </h4>

                <p className="text-sm text-gray-500 mt-2 leading-relaxed">
                  {section.description}
                </p>

                <p className="text-xs text-gray-400 mt-5">
                  Coming soon
                </p>
              </div>
            ))}
          </div>
        </section>

        <footer className="mt-16 border-t border-gray-200 pt-6">
          <p className="text-xs text-gray-400 text-center">
            © {new Date().getFullYear()} PURESPACE · Office Cleaning
          </p>
        </footer>
      </div>
    </main>
  );
}
