import LogoutButton from "./LogoutButton";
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
  ClipboardList,
  Clock3,
  TrendingUp,
  ArrowUpRight,
  BriefcaseBusiness,
  ShieldCheck,
  Settings,
} from "lucide-react";

import { getCurrentOfficeCleaningAdmin } from "@/lib/office-cleaning-admin-current";

const navigation = [
  { label: "Dashboard", icon: LayoutDashboard, active: true },
  { label: "Clients & Properties", icon: Building2 },
  { label: "Cleaning Team", icon: Users },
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
  },
  {
    title: "Cleaning Team",
    value: "—",
    description: "Registered team members",
    icon: Users,
  },
  {
    title: "Scheduled Services",
    value: "—",
    description: "Upcoming cleaning services",
    icon: CalendarDays,
  },
  {
    title: "Hours Worked",
    value: "—",
    description: "Hours recorded",
    icon: Clock3,
  },
];

export default async function OfficeCleaningDashboardPage() {
  const admin = await getCurrentOfficeCleaningAdmin();

  if (!admin) {
    redirect("/office-cleaning-management");
  }

  return (
    <main className="flex min-h-screen bg-[#F4F7FB] text-[#172D50]">
      {/* Sidebar */}
      <aside className="hidden w-[260px] shrink-0 flex-col border-r border-[#E7EDF4] bg-white lg:flex">
        <div className="flex h-[90px] items-center gap-3 border-b border-[#EEF2F6] px-6">
          <div className="h-11 w-11 overflow-hidden rounded-xl">
            <Image
              src="/images/logo.jpg"
              alt="PureSpace"
              width={44}
              height={44}
              priority
              className="h-full w-full object-cover"
            />
          </div>

          <div>
            <h1 className="text-lg font-black tracking-tight">
              PureSpace
            </h1>
            <p className="text-[9px] font-bold uppercase tracking-[2px] text-[#8092A6]">
              Office Cleaning
            </p>
          </div>
        </div>

        <div className="px-5 pb-3 pt-7">
          <p className="text-[10px] font-bold uppercase tracking-[2px] text-[#A0ADBB]">
            Workspace
          </p>
        </div>

        <nav className="flex-1 space-y-1 px-3">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.label}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-[13px] font-semibold ${
                  item.active
                    ? "bg-[#172D50] text-white shadow-sm"
                    : "text-[#708197]"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                {item.label}
                {item.active && (
                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#8ED8E7]" />
                )}
              </div>
            );
          })}
               </nav>

        <div className="px-3 pb-3">
          <LogoutButton />
        </div>

        <div className="m-4 rounded-2xl border border-[#E5EDF5] bg-[#F7FAFD] p-4">
          <div className="mb-2 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#3982B8]" />
            <span className="text-xs font-bold text-[#344B64]">
              Secure workspace
            </span>
          </div>
          <p className="text-[11px] leading-5 text-[#8292A4]">
            Independent Office Cleaning administration.
          </p>
        </div>
      </aside>

      {/* Main content */}
      <section className="min-w-0 flex-1">
        {/* Topbar */}
        <header className="flex min-h-[90px] items-center justify-between border-b border-[#E7EDF4] bg-white px-5 sm:px-8 lg:px-10">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="h-10 w-10 overflow-hidden rounded-xl">
              <Image
                src="/images/logo.jpg"
                alt="PureSpace"
                width={40}
                height={40}
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <p className="font-black">PureSpace</p>
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#8092A6]">
                Office Cleaning
              </p>
            </div>
          </div>

          <div className="hidden lg:block">
            <p className="text-xs font-medium text-[#8B9AAC]">
              Office Cleaning / Dashboard
            </p>
            <h2 className="mt-1 text-xl font-bold">
              Management Workspace
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-bold text-[#263B52]">
                {admin.fullName}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#8A9AAB]">
                {admin.role}
              </p>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAF2FC] text-sm font-black text-[#285B91]">
              {admin.fullName.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Dashboard body */}
        <div className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[2px] text-[#3982B8]">
                Overview
              </p>

              <h1 className="text-2xl font-black tracking-tight text-[#172D50] sm:text-3xl">
                Welcome back, {admin.fullName}
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-6 text-[#7B8DA1]">
                Here is your Office Cleaning management overview.
                Manage your clients, cleaning team and daily operations
                from one place.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[#E5EDF5] bg-white px-4 py-3 text-xs font-semibold text-[#657A91] shadow-sm">
              <BriefcaseBusiness className="h-4 w-4 text-[#3982B8]" />
              Office Cleaning Division
            </div>
          </div>

          {/* Overview cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {overviewCards.map((card) => {
              const Icon = card.icon;

              return (
                <div
                  key={card.title}
                  className="rounded-2xl border border-[#E8EEF5] bg-white p-5 shadow-[0_4px_18px_rgba(33,65,99,0.035)]"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EDF4FC] text-[#397EB7]">
                      <Icon className="h-5 w-5" />
                    </div>

                    <ArrowUpRight className="h-4 w-4 text-[#B1BFCD]" />
                  </div>

                  <p className="mt-5 text-sm font-semibold text-[#73859A]">
                    {card.title}
                  </p>

                  <p className="mt-1 text-3xl font-black text-[#172D50]">
                    {card.value}
                  </p>

                  <p className="mt-2 text-[11px] text-[#9AA8B7]">
                    {card.description}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Main workspace */}
          <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="rounded-2xl border border-[#E8EEF5] bg-white p-6 xl:col-span-2">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-[#243B54]">
                    Operations Overview
                  </h3>
                  <p className="mt-1 text-xs text-[#8A9AAB]">
                    Your daily management activity
                  </p>
                </div>

                <ClipboardList className="h-5 w-5 text-[#7D9BB8]" />
              </div>

              <div className="mt-6 flex min-h-[190px] flex-col items-center justify-center rounded-xl border border-dashed border-[#DCE6F0] bg-[#FAFCFE] px-5 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#EDF4FC] text-[#397EB7]">
                  <LayoutDashboard className="h-5 w-5" />
                </div>

                <p className="text-sm font-bold text-[#425970]">
                  Your operations will appear here
                </p>

                <p className="mt-2 max-w-sm text-xs leading-5 text-[#91A0B0]">
                  Once clients, properties, team members and cleaning
                  schedules are connected, this area will display your
                  operational activity.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E8EEF5] bg-white p-6">
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-[#3982B8]" />
                <h3 className="font-bold text-[#243B54]">
                  Workspace Access
                </h3>
              </div>

              <div className="mt-6 rounded-xl bg-[#F5F9FD] p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#3982B8] shadow-sm">
                    <ShieldCheck className="h-5 w-5" />
                  </div>

                  <div>
                    <p className="text-sm font-bold text-[#344B64]">
                      {admin.fullName}
                    </p>
                    <p className="text-[10px] text-[#8394A6]">
                      {admin.email}
                    </p>
                  </div>
                </div>

                <div className="mt-4 border-t border-[#E5EDF5] pt-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#91A0B0]">
                    Access role
                  </p>
                  <p className="mt-1 text-sm font-bold capitalize text-[#285B91]">
                    {admin.role}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2 text-xs font-medium text-[#56866F]">
                  <span className="h-2 w-2 rounded-full bg-[#69B58A]" />
                  Verified administrator
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming modules */}
          <div className="mt-8">
            <div className="mb-4">
              <h3 className="font-bold text-[#243B54]">
                Management Modules
              </h3>
              <p className="mt-1 text-xs text-[#8A9AAB]">
                Your operational tools will be available here as each
                module is implemented.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: "Clients & Properties", icon: Building2 },
                { label: "Cleaning Team", icon: Users },
                { label: "Schedules & Tasks", icon: CalendarDays },
                { label: "Inventory & Supplies", icon: Package },
              ].map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 rounded-xl border border-[#E8EEF5] bg-white p-4"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDF4FC] text-[#397EB7]">
                      <Icon className="h-5 w-5" />
                    </div>

                    <div>
                      <p className="text-xs font-bold text-[#40566D]">
                        {item.label}
                      </p>
                      <p className="mt-1 text-[10px] text-[#9AA8B7]">
                        Module in development
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <footer className="mt-10 border-t border-[#E5ECF3] pt-5 text-center text-[10px] tracking-wide text-[#A0ADBB]">
            PURESPACE OFFICE CLEANING · MANAGEMENT WORKSPACE
          </footer>
        </div>
      </section>
    </main>
  );
}
