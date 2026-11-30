
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  Users,
  CalendarDays,
  Package,
  FileText,
  Clock3,
  TrendingUp,
  ArrowUpRight,
  BriefcaseBusiness,
  ShieldCheck,
  Settings,
  ClipboardList,
  Sparkles,
  ChevronRight,
  Search,
  Filter,
} from "lucide-react";

import { getCurrentOfficeCleaningAdmin } from "@/lib/office-cleaning-admin-current";
import LogoutButton from "./LogoutButton";

const CLIENTS_URL =
  "/office-cleaning-management/dashboard/clients";

const CLEANING_TEAM_URL =
  "/office-cleaning-management/dashboard/cleaning-team";

const navigation = [
  {
    label: "Dashboard",
    icon: LayoutDashboard,
    href: "/office-cleaning-management/dashboard",
    active: true,
  },
  {
    label: "Clients & Properties",
    icon: Building2,
    href: CLIENTS_URL,
  },
  {
    label: "Cleaning Team",
    icon: Users,
    href: CLEANING_TEAM_URL,
  },
  { label: "Schedules & Tasks", icon: CalendarDays },
  { label: "Inventory", icon: Package },
  { label: "Invoices", icon: FileText },
  { label: "Reports", icon: TrendingUp },
];

const overviewCards = [
  {
    title: "Active Clients",
    value: "—",
    description: "Registered office clients",
    icon: Building2,
    color: "#3698D4",
    background: "#E8F4FC",
  },
  {
    title: "Cleaning Team",
    value: "—",
    description: "Registered team members",
    icon: Users,
    color: "#25A6A4",
    background: "#E6F7F5",
  },
  {
    title: "Scheduled Services",
    value: "—",
    description: "Upcoming cleaning services",
    icon: CalendarDays,
    color: "#5687C4",
    background: "#EDF2FC",
  },
  {
    title: "Hours Worked",
    value: "—",
    description: "Hours recorded",
    icon: Clock3,
    color: "#279D9A",
    background: "#E7F5F3",
  },
];

const modules = [
  {
    label: "Clients & Properties",
    icon: Building2,
    color: "#398FC5",
    bg: "#EAF4FA",
    href: CLIENTS_URL,
  },
  {
    label: "Cleaning Team",
    icon: Users,
    color: "#269F9D",
    bg: "#E6F5F3",
    href: CLEANING_TEAM_URL,
  },
  {
    label: "Schedules & Tasks",
    icon: CalendarDays,
    color: "#648DC2",
    bg: "#EDF2FA",
  },
  {
    label: "Inventory & Supplies",
    icon: Package,
    color: "#299F91",
    bg: "#E8F5F1",
  },
];

export default async function OfficeCleaningDashboardPage() {
  const admin = await getCurrentOfficeCleaningAdmin();

  if (!admin) {
    redirect("/office-cleaning-management");
  }

  return (
    <main className="flex min-h-screen bg-[#EDF4F8] text-[#173451]">
      {/* SIDEBAR */}
      <aside className="hidden w-[260px] shrink-0 flex-col bg-[#173451] text-white lg:flex">
        <div className="flex h-[88px] items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-white p-1">
            <Image
              src="/images/logo.jpg"
              alt="PureSpace"
              width={48}
              height={48}
              className="h-full w-full object-contain"
              priority
            />
          </div>

          <div>
            <h1 className="text-[19px] font-black tracking-tight">
              PureSpace
            </h1>
            <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[2px] text-[#7DD5D0]">
              Office Cleaning
            </p>
          </div>
        </div>

        <div className="px-5 pb-3 pt-7">
          <p className="text-[11px] font-bold uppercase tracking-[2px] text-[#91AFC2]">
            Workspace
          </p>
        </div>

        <nav className="flex-1 space-y-1.5 px-3">
          {navigation.map((item) => {
            const Icon = item.icon;

            const linkClass = `flex items-center gap-3 rounded-xl px-4 py-3.5 text-[13px] font-semibold transition ${
              item.active
                ? "border border-[#65C8C2]/20 bg-[#2A5470] text-white shadow-sm"
                : "text-[#C0D2DF] hover:bg-white/10 hover:text-white"
            }`;

            const content = (
              <>
                <Icon
                  className={`h-[18px] w-[18px] ${
                    item.active
                      ? "text-[#79D5CF]"
                      : "text-[#A7C0D1]"
                  }`}
                />
                {item.label}
                {item.active && (
                  <span className="ml-auto h-2 w-2 rounded-full bg-[#79D5CF]" />
                )}
              </>
            );

            return item.href ? (
              <Link
                key={item.label}
                href={item.href}
                className={linkClass}
              >
                {content}
              </Link>
            ) : (
              <div
                key={item.label}
                className="flex cursor-default items-center gap-3 rounded-xl px-4 py-3.5 text-[13px] font-semibold text-[#C0D2DF]"
              >
                {content}
              </div>
            );
          })}
        </nav>

        <div className="mx-4 mb-3 rounded-xl border border-white/10 bg-white/[0.06] p-4">
          <div className="mb-2 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#79D5CF]" />
            <span className="text-[12px] font-bold text-white">
              Secure workspace
            </span>
          </div>
          <p className="text-[11px] leading-5 text-[#B0C5D4]">
            Independent Office Cleaning administration.
          </p>
        </div>

        <div className="border-t border-white/10 px-3 py-3">
          <LogoutButton />
        </div>

        <div className="px-5 pb-5 text-[10px] font-medium tracking-wider text-[#88A8BB]">
          PURESPACE · OFFICE DIVISION
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <section className="min-w-0 flex-1">
        {/* TOPBAR */}
        <header className="flex min-h-[84px] items-center justify-between border-b border-[#DDE9F0] bg-white/90 px-5 sm:px-8 lg:px-9">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="h-10 w-10 overflow-hidden rounded-lg">
              <Image
                src="/images/logo.jpg"
                alt="PureSpace"
                width={40}
                height={40}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="text-[17px] font-black">PureSpace</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#269E9C]">
                Office Cleaning
              </p>
            </div>
          </div>

          <div className="hidden lg:block">
            <p className="text-[12px] font-medium text-[#8499AA]">
              Office Cleaning / Dashboard
            </p>
            <h2 className="mt-1 text-[18px] font-bold text-[#173451]">
              Management Workspace
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-[14px] font-bold text-[#173451]">
                {admin.fullName}
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#299F9B]">
                {admin.role}
              </p>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#CDE8E7] bg-[#E8F6F4] text-sm font-black text-[#218F91]">
              {admin.fullName.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* DASHBOARD BODY */}
        <div className="mx-auto max-w-[1600px] px-5 py-8 sm:px-8 lg:px-10 lg:py-9">
          {/* WELCOME */}
          <div className="mb-8 flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="h-1.5 w-5 rounded-full bg-[#2EAAA5]" />
                <p className="text-[11px] font-bold uppercase tracking-[2px] text-[#268F9C]">
                  Overview
                </p>
              </div>

              <h1 className="text-[27px] font-black tracking-tight text-[#173451] sm:text-[30px]">
                Welcome back, {admin.fullName}
              </h1>

              <p className="mt-2 max-w-2xl text-[14px] leading-6 text-[#71899C]">
                Manage your clients, cleaning team and daily operations
                from one centralized workspace.
              </p>
            </div>

            <div className="flex w-fit items-center gap-3 rounded-xl border border-[#D5E9ED] bg-white px-4 py-3 shadow-sm">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F5F5] text-[#299F9B]">
                <BriefcaseBusiness className="h-[18px] w-[18px]" />
              </div>
              <div>
                <p className="text-[12px] font-bold text-[#294A63]">
                  Office Cleaning Division
                </p>
                <p className="mt-0.5 text-[11px] text-[#8CA1B1]">
                  Management portal
                </p>
              </div>
            </div>
          </div>

          {/* STATISTICS */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {overviewCards.map((card) => {
              const Icon = card.icon;

              return (
                <div
                  key={card.title}
                  className="rounded-2xl border border-[#DCE8EF] bg-white p-5 shadow-[0_4px_16px_rgba(31,75,103,0.045)] transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <div
                      className="flex h-11 w-11 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: card.background,
                        color: card.color,
                      }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-[#A9BBC8]" />
                  </div>

                  <p className="mt-5 text-[13px] font-semibold text-[#6E879A]">
                    {card.title}
                  </p>

                  <p className="mt-1 text-[29px] font-black tracking-tight text-[#173451]">
                    {card.value}
                  </p>

                  <p className="mt-1 text-[11px] text-[#9AABB9]">
                    {card.description}
                  </p>

                  <div
                    className="mt-4 h-[3px] w-10 rounded-full"
                    style={{ backgroundColor: card.color }}
                  />
                </div>
              );
            })}
          </div>

          {/* OPERATIONS TABLE */}
          <section className="mt-8 overflow-hidden rounded-2xl border border-[#DCE8EF] bg-white shadow-[0_5px_22px_rgba(31,75,103,0.05)]">
            <div className="flex flex-col justify-between gap-4 border-b border-[#E5EDF2] px-6 py-5 sm:flex-row sm:items-center lg:px-7">
              <div>
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E6F4F3] text-[#269F9D]">
                    <ClipboardList className="h-[19px] w-[19px]" />
                  </div>

                  <div>
                    <h3 className="text-[16px] font-bold text-[#173451]">
                      Operations Overview
                    </h3>
                    <p className="mt-1 text-[12px] text-[#8BA0B0]">
                      Manage and monitor your office cleaning services
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled
                  className="flex cursor-not-allowed items-center gap-2 rounded-lg border border-[#DCE8EF] bg-[#F8FBFD] px-3 py-2 text-[12px] font-semibold text-[#8BA0B0] opacity-80"
                >
                  <Filter className="h-4 w-4" />
                  Filter
                </button>

                <button
                  type="button"
                  disabled
                  className="flex cursor-not-allowed items-center gap-2 rounded-lg border border-[#DCE8EF] bg-[#F8FBFD] px-3 py-2 text-[12px] font-semibold text-[#8BA0B0] opacity-80"
                >
                  <Search className="h-4 w-4" />
                  Search
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead>
                  <tr className="bg-[#F2F8FB] text-[11px] font-bold uppercase tracking-wider text-[#718A9D]">
                    <th className="px-6 py-4">Client / Company</th>
                    <th className="px-6 py-4">Service</th>
                    <th className="px-6 py-4">Scheduled Date</th>
                    <th className="px-6 py-4">Assigned Team</th>
                    <th className="px-6 py-4">Status</th>
                  </tr>
                </thead>

                <tbody>
                  <tr>
                    <td colSpan={5} className="px-6 py-16 text-center">
                      <div className="mx-auto flex max-w-md flex-col items-center">
                        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF4FA] text-[#398FC5]">
                          <CalendarDays className="h-7 w-7" />
                        </div>

                        <p className="text-[14px] font-bold text-[#36536B]">
                          No cleaning services to display yet
                        </p>

                        <p className="mt-2 text-[12px] leading-6 text-[#8B9FAF]">
                          Once clients and cleaning schedules are registered,
                          their services, assigned teams and statuses will
                          appear in this table.
                        </p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex flex-col justify-between gap-2 border-t border-[#E5EDF2] bg-[#FAFCFD] px-6 py-4 sm:flex-row sm:items-center">
              <p className="text-[11px] text-[#91A5B3]">
                Operational records will appear here when available.
              </p>
              <p className="text-[11px] font-semibold text-[#8CA1B1]">
                Office Cleaning Management
              </p>
            </div>
          </section>

          {/* ADMIN PROFILE */}
          <section className="mt-6 rounded-2xl border border-[#DCE8EF] bg-white p-6 shadow-[0_4px_16px_rgba(31,75,103,0.035)]">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F4F3] text-[#269F9D]">
                  <Settings className="h-5 w-5" />
                </div>

                <div>
                  <h3 className="text-[15px] font-bold text-[#173451]">
                    Workspace Access
                  </h3>
                  <p className="mt-1 text-[12px] text-[#8BA0B0]">
                    Administrator account information
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 rounded-xl bg-[#F5FAFC] px-5 py-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#91A5B3]">
                    Account
                  </p>
                  <p className="mt-1 text-[12px] font-bold text-[#29475F]">
                    {admin.fullName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#8299AA]">
                    {admin.email}
                  </p>
                </div>

                <div className="hidden h-9 w-px bg-[#DFEAF0] sm:block" />

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#91A5B3]">
                    Access role
                  </p>
                  <p className="mt-1 text-[12px] font-bold capitalize text-[#278F96]">
                    {admin.role}
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-lg bg-[#E7F5EF] px-3 py-2">
                  <span className="h-2 w-2 rounded-full bg-[#45AD83]" />
                  <span className="text-[11px] font-semibold text-[#43896D]">
                    Verified administrator
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* MANAGEMENT MODULES */}
          <div className="mt-8">
            <div className="mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#2AA6A1]" />
                <h3 className="text-[15px] font-bold text-[#173451]">
                  Management Modules
                </h3>
              </div>

              <p className="mt-1 text-[12px] text-[#8399AA]">
                Your operational tools in one place.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {modules.map((item) => {
                const Icon = item.icon;

                const content = (
                  <>
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: item.bg,
                        color: item.color,
                      }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-bold text-[#36536B]">
                        {item.label}
                      </p>
                      <p className="mt-1 text-[11px] text-[#91A5B3]">
                        {item.href
                          ? "Open management module"
                          : "Module in development"}
                      </p>
                    </div>

                    <ChevronRight className="h-4 w-4 text-[#A5B8C4]" />
                  </>
                );

                return item.href ? (
                  <Link
                    key={item.label}
                    href={item.href}
                    className="flex items-center gap-3 rounded-xl border border-[#DCE8EF] bg-white p-4 transition hover:border-[#9ED5D5] hover:shadow-sm"
                  >
                    {content}
                  </Link>
                ) : (
                  <div
                    key={item.label}
                    className="flex cursor-default items-center gap-3 rounded-xl border border-[#DCE8EF] bg-white p-4"
                  >
                    {content}
                  </div>
                );
              })}
            </div>
          </div>

          {/* FOOTER */}
          <footer className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-[#DCE8EF] pt-5 text-[10px] font-medium tracking-wider text-[#91A5B3] sm:flex-row">
            <span>PURESPACE OFFICE CLEANING</span>
            <span>MANAGEMENT WORKSPACE</span>
          </footer>
        </div>
      </section>
    </main>
  );
}
