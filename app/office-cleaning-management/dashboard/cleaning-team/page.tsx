
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Edit3,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Users,
  UserRound,
  UserRoundCheck,
  UserRoundX,
  X,
} from "lucide-react";

import LogoutButton from "../LogoutButton";

type TeamMember = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  position: string;
  hire_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type TeamForm = {
  full_name: string;
  email: string;
  phone: string;
  address: string;
  position: string;
  hire_date: string;
};

const emptyForm: TeamForm = {
  full_name: "",
  email: "",
  phone: "",
  address: "",
  position: "Cleaner",
  hire_date: "",
};

const navigation = [
  {
    label: "Dashboard",
    href: "/office-cleaning-management/dashboard",
    icon: ClipboardList,
  },
  {
    label: "Clients & Properties",
    href: "/office-cleaning-management/dashboard/clients",
    icon: BriefcaseBusiness,
  },
  {
    label: "Cleaning Team",
    href: "/office-cleaning-management/dashboard/cleaning-team",
    icon: Users,
  },
];

export default function CleaningTeamPage() {
  const router = useRouter();

  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] =
    useState<TeamMember | null>(null);
  const [form, setForm] = useState<TeamForm>(emptyForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/office-cleaning-management/cleaning-team",
        { cache: "no-store" }
      );

      if (response.status === 401) {
        router.replace("/office-cleaning-management");
        return;
      }

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load the cleaning team.");
      }

      setTeam(result.team ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading the team."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const activeCount = team.filter((member) => member.is_active).length;
  const inactiveCount = team.length - activeCount;

  const filteredTeam = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return team;

    return team.filter((member) =>
      [
        member.full_name,
        member.email ?? "",
        member.phone ?? "",
        member.position,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [team, search]);

  function openNewMemberModal() {
    setEditingMember(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  function openEditModal(member: TeamMember) {
    setEditingMember(member);
    setForm({
      full_name: member.full_name,
      email: member.email ?? "",
      phone: member.phone ?? "",
      address: member.address ?? "",
      position: member.position,
      hire_date: member.hire_date ?? "",
    });
    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;
    setModalOpen(false);
    setEditingMember(null);
    setForm(emptyForm);
    setError("");
  }

  function updateField(field: keyof TeamForm, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const isEditing = Boolean(editingMember);

      const response = await fetch(
        "/api/office-cleaning-management/cleaning-team",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(isEditing ? { id: editingMember!.id } : {}),
            full_name: form.full_name,
            email: form.email,
            phone: form.phone,
            address: form.address,
            position: form.position,
            hire_date: form.hire_date,
          }),
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace("/office-cleaning-management");
        return;
      }

      if (!response.ok) {
        throw new Error(result.error || "Could not save the team member.");
      }

      setSuccess(
        isEditing
          ? "Team member updated successfully."
          : "New team member added successfully."
      );

      setModalOpen(false);
      setEditingMember(null);
      setForm(emptyForm);

      await loadTeam();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(member: TeamMember) {
    const action = member.is_active ? "deactivate" : "activate";

    if (
      !window.confirm(
        `Are you sure you want to ${action} ${member.full_name}?`
      )
    ) {
      return;
    }

    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        "/api/office-cleaning-management/cleaning-team",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: member.id,
            is_active: !member.is_active,
          }),
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace("/office-cleaning-management");
        return;
      }

      if (!response.ok) {
        throw new Error(result.error || "Could not update member status.");
      }

      setSuccess(
        `${member.full_name} has been ${action}d successfully.`
      );

      await loadTeam();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update status."
      );
    }
  }

  const inputStyle = {
    width: "100%",
    padding: "12px 14px",
    border: "1px solid #DCE5EC",
    borderRadius: "9px",
    outline: "none",
    color: "#173451",
    fontSize: "13px",
    background: "#FFFFFF",
  } as const;

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        background: "#F5F8FA",
        color: "#173451",
        fontFamily: "Arial, sans-serif",
      }}
    >
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(10, 30, 50, .35)",
            zIndex: 19,
          }}
        />
      )}

      <aside
        style={{
          width: "248px",
          flexShrink: 0,
          background: "#FFFFFF",
          borderRight: "1px solid #E5EDF2",
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          position: "fixed",
          top: 0,
          bottom: 0,
          left: 0,
          zIndex: 20,
          transform: sidebarOpen ? "translateX(0)" : undefined,
        }}
        className="office-sidebar"
      >
        <div
          style={{
            padding: "25px 24px",
            borderBottom: "1px solid #EDF1F4",
          }}
        >
          <Image
            src="/images/logo.jpg"
            alt="PURESPACE"
            width={155}
            height={52}
            style={{ objectFit: "contain", objectPosition: "left center" }}
            priority
          />
          <p
            style={{
              margin: "12px 0 0",
              fontSize: "10px",
              letterSpacing: "1.5px",
              fontWeight: 700,
              color: "#7A94A8",
            }}
          >
            OFFICE CLEANING MANAGEMENT
          </p>
        </div>

        <div style={{ padding: "25px 14px", flex: 1 }}>
          <p
            style={{
              margin: "0 12px 14px",
              color: "#9AAAB6",
              fontSize: "10px",
              fontWeight: 700,
              letterSpacing: "1.3px",
            }}
          >
            WORKSPACE
          </p>

          {navigation.map((item) => {
            const Icon = item.icon;
            const active = item.label === "Cleaning Team";

            return (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "13px 14px",
                  marginBottom: "5px",
                  textDecoration: "none",
                  borderRadius: "9px",
                  background: active ? "#EAF4FA" : "transparent",
                  color: active ? "#287FB5" : "#647D90",
                  fontSize: "13px",
                  fontWeight: active ? 700 : 500,
                }}
              >
                <Icon size={18} />
                {item.label}
                {active && (
                  <span
                    style={{
                      marginLeft: "auto",
                      width: "6px",
                      height: "6px",
                      borderRadius: "50%",
                      background: "#2EAAA5",
                    }}
                  />
                )}
              </Link>
            );
          })}

          <div
            style={{
              margin: "27px 12px 12px",
              color: "#9AAAB6",
              fontSize: "10px",
              fontWeight: 700,
              letterSpacing: "1.3px",
            }}
          >
            OPERATIONS
          </div>

          {[
            "Cleaning Schedule",
            "Inventory",
            "Invoices & Payments",
            "Reports",
          ].map((item) => (
            <div
              key={item}
              style={{
                padding: "12px 14px",
                color: "#A1AFB9",
                fontSize: "12px",
                display: "flex",
                alignItems: "center",
                gap: "12px",
                cursor: "not-allowed",
              }}
            >
              <ClipboardList size={17} />
              {item}
              <span
                style={{
                  marginLeft: "auto",
                  fontSize: "9px",
                  color: "#A1AFB9",
                }}
              >
                SOON
              </span>
            </div>
          ))}
        </div>

        <div
          style={{
            padding: "18px",
            borderTop: "1px solid #EDF1F4",
          }}
        >
          <LogoutButton />
        </div>
      </aside>

      <main
        style={{
          flex: 1,
          minWidth: 0,
          marginLeft: "248px",
          padding: "30px 38px 50px",
        }}
        className="office-main"
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "32px",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button
              onClick={() => setSidebarOpen(true)}
              className="mobile-menu"
              aria-label="Open menu"
              style={{
                display: "none",
                border: "1px solid #DFE8EE",
                background: "#FFFFFF",
                padding: "9px",
                borderRadius: "8px",
                color: "#173451",
              }}
            >
              <Menu size={19} />
            </button>
            <div>
              <p
                style={{
                  color: "#8CA0AF",
                  fontSize: "11px",
                  margin: "0 0 6px",
                }}
              >
                Office Cleaning / Human Resources / Cleaning Team
              </p>
              <h1
                style={{
                  margin: 0,
                  fontSize: "25px",
                  fontWeight: 700,
                  color: "#173451",
                }}
              >
                Cleaning Team
              </h1>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "9px",
              color: "#668195",
              fontSize: "12px",
            }}
          >
            <ShieldCheck size={17} color="#2EAAA5" />
            <span>Management Workspace</span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "16px",
            flexWrap: "wrap",
            marginBottom: "25px",
          }}
        >
          <div>
            <h2 style={{ fontSize: "19px", margin: "0 0 7px" }}>
              Human Resources
            </h2>
            <p style={{ color: "#8297A6", fontSize: "12px", margin: 0 }}>
              Manage your Office Cleaning staff and team information.
            </p>
          </div>

          <button
            onClick={openNewMemberModal}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              border: "none",
              background: "#398FC5",
              color: "#FFFFFF",
              padding: "12px 17px",
              borderRadius: "9px",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
              boxShadow: "0 3px 8px rgba(57,143,197,.18)",
            }}
          >
            <Plus size={16} />
            Add New Cleaner
          </button>
        </div>

        {error && !modalOpen && (
          <div
            style={{
              padding: "12px 15px",
              marginBottom: "18px",
              background: "#FFF0EF",
              color: "#B54742",
              borderRadius: "9px",
              fontSize: "12px",
            }}
          >
            {error}
          </div>
        )}

        {success && (
          <div
            style={{
              padding: "12px 15px",
              marginBottom: "18px",
              background: "#EAF7F3",
              color: "#27836C",
              borderRadius: "9px",
              fontSize: "12px",
              display: "flex",
              gap: "8px",
              alignItems: "center",
            }}
          >
            <Check size={16} />
            {success}
            <button
              onClick={() => setSuccess("")}
              style={{
                marginLeft: "auto",
                background: "none",
                border: "none",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: "16px",
            marginBottom: "25px",
          }}
        >
          {[
            {
              title: "Total Team Members",
              value: team.length,
              icon: Users,
              color: "#398FC5",
              background: "#EAF4FA",
            },
            {
              title: "Active Cleaners",
              value: activeCount,
              icon: UserRoundCheck,
              color: "#2EAAA5",
              background: "#E8F6F3",
            },
            {
              title: "Inactive Members",
              value: inactiveCount,
              icon: UserRoundX,
              color: "#D69A55",
              background: "#FFF5E9",
            },
          ].map((card) => {
            const Icon = card.icon;

            return (
              <div
                key={card.title}
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E9EFF3",
                  borderRadius: "12px",
                  padding: "20px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                }}
              >
                <div>
                  <p
                    style={{
                      margin: "0 0 12px",
                      color: "#8397A6",
                      fontSize: "11px",
                    }}
                  >
                    {card.title}
                  </p>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "26px",
                      fontWeight: 700,
                      color: "#173451",
                    }}
                  >
                    {loading ? "—" : card.value}
                  </p>
                </div>
                <div
                  style={{
                    width: "43px",
                    height: "43px",
                    borderRadius: "11px",
                    background: card.background,
                    color: card.color,
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Icon size={21} />
                </div>
              </div>
            );
          })}
        </div>

        <section
          style={{
            background: "#FFFFFF",
            border: "1px solid #E9EFF3",
            borderRadius: "12px",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              padding: "20px 22px",
              borderBottom: "1px solid #EDF1F4",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "15px",
            }}
          >
            <div>
              <h3 style={{ margin: "0 0 5px", fontSize: "15px" }}>
                Team Members
              </h3>
              <p style={{ margin: 0, fontSize: "11px", color: "#91A2AE" }}>
                Your registered Office Cleaning personnel
              </p>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                border: "1px solid #DFE7ED",
                borderRadius: "8px",
                padding: "0 11px",
                width: "min(100%, 265px)",
                background: "#FFFFFF",
              }}
            >
              <Search size={16} color="#8BA0AF" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search team members..."
                style={{
                  width: "100%",
                  border: "none",
                  outline: "none",
                  padding: "11px 0",
                  fontSize: "11px",
                  color: "#173451",
                }}
              />
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                minWidth: "850px",
              }}
            >
              <thead>
                <tr style={{ background: "#F8FAFB" }}>
                  {[
                    "TEAM MEMBER",
                    "EMAIL ADDRESS",
                    "PHONE NUMBER",
                    "POSITION",
                    "STATUS",
                    "ACTIONS",
                  ].map((heading) => (
                    <th
                      key={heading}
                      style={{
                        textAlign: "left",
                        padding: "14px 17px",
                        color: "#8A9BA8",
                        fontSize: "9px",
                        letterSpacing: ".7px",
                        fontWeight: 700,
                      }}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} style={{ padding: "45px", textAlign: "center" }}>
                      <Loader2
                        size={23}
                        color="#398FC5"
                        style={{ animation: "spin 1s linear infinite" }}
                      />
                      <p style={{ color: "#8CA0AF", fontSize: "12px" }}>
                        Loading team members...
                      </p>
                    </td>
                  </tr>
                ) : filteredTeam.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      style={{
                        textAlign: "center",
                        padding: "55px 20px",
                      }}
                    >
                      <div
                        style={{
                          width: "48px",
                          height: "48px",
                          borderRadius: "50%",
                          background: "#EDF4F8",
                          display: "grid",
                          placeItems: "center",
                          margin: "0 auto 14px",
                          color: "#398FC5",
                        }}
                      >
                        <Users size={22} />
                      </div>
                      <p
                        style={{
                          color: "#173451",
                          fontSize: "13px",
                          fontWeight: 700,
                          margin: "0 0 6px",
                        }}
                      >
                        {search
                          ? "No matching team members"
                          : "No team members yet"}
                      </p>
                      <p
                        style={{
                          color: "#91A2AE",
                          fontSize: "11px",
                          margin: 0,
                        }}
                      >
                        {search
                          ? "Try another name, email or position."
                          : "Add your first cleaner to start building your team."}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredTeam.map((member) => (
                    <tr
                      key={member.id}
                      style={{ borderTop: "1px solid #EDF1F4" }}
                    >
                      <td style={{ padding: "15px 17px" }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                          }}
                        >
                          <div
                            style={{
                              width: "35px",
                              height: "35px",
                              borderRadius: "50%",
                              background: "#EAF4FA",
                              color: "#398FC5",
                              display: "grid",
                              placeItems: "center",
                              flexShrink: 0,
                            }}
                          >
                            <UserRound size={17} />
                          </div>
                          <div>
                            <p
                              style={{
                                margin: 0,
                                fontSize: "12px",
                                fontWeight: 700,
                                color: "#173451",
                              }}
                            >
                              {member.full_name}
                            </p>
                            <p
                              style={{
                                margin: "4px 0 0",
                                fontSize: "10px",
                                color: "#98A8B4",
                              }}
                            >
                              {member.hire_date
                                ? `Since ${new Date(
                                    `${member.hire_date}T12:00:00`
                                  ).toLocaleDateString("en-CA")}`
                                : "No hire date"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td
                        style={{
                          padding: "15px 17px",
                          fontSize: "11px",
                          color: "#647D90",
                        }}
                      >
                        {member.email || "—"}
                      </td>

                      <td
                        style={{
                          padding: "15px 17px",
                          fontSize: "11px",
                          color: "#647D90",
                        }}
                      >
                        {member.phone || "—"}
                      </td>

                      <td
                        style={{
                          padding: "15px 17px",
                          fontSize: "11px",
                          color: "#647D90",
                        }}
                      >
                        {member.position}
                      </td>

                      <td style={{ padding: "15px 17px" }}>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "6px 9px",
                            borderRadius: "20px",
                            background: member.is_active
                              ? "#E8F6F1"
                              : "#F1F2F4",
                            color: member.is_active
                              ? "#27836C"
                              : "#87939C",
                            fontSize: "10px",
                            fontWeight: 700,
                          }}
                        >
                          <span
                            style={{
                              width: "6px",
                              height: "6px",
                              borderRadius: "50%",
                              background: member.is_active
                                ? "#2EAAA5"
                                : "#9AA5AD",
                            }}
                          />
                          {member.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td style={{ padding: "15px 17px" }}>
                        <div style={{ display: "flex", gap: "7px" }}>
                          <button
                            onClick={() => openEditModal(member)}
                            title="Edit team member"
                            style={{
                              border: "1px solid #DFE8EE",
                              background: "#FFFFFF",
                              color: "#398FC5",
                              borderRadius: "7px",
                              padding: "7px",
                              cursor: "pointer",
                            }}
                          >
                            <Edit3 size={14} />
                          </button>

                          <button
                            onClick={() => toggleStatus(member)}
                            title={
                              member.is_active ? "Deactivate" : "Activate"
                            }
                            style={{
                              border: "1px solid #DFE8EE",
                              background: "#FFFFFF",
                              color: member.is_active
                                ? "#D18B50"
                                : "#2EAAA5",
                              borderRadius: "7px",
                              padding: "7px",
                              cursor: "pointer",
                            }}
                          >
                            {member.is_active ? (
                              <UserRoundX size={14} />
                            ) : (
                              <UserRoundCheck size={14} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div
            style={{
              borderTop: "1px solid #EDF1F4",
              padding: "13px 20px",
              color: "#91A2AE",
              fontSize: "10px",
            }}
          >
            Showing {loading ? "—" : filteredTeam.length} of{" "}
            {loading ? "—" : team.length} team members
          </div>
        </section>

        <div
          style={{
            marginTop: "20px",
            padding: "16px 18px",
            background: "#EDF4F8",
            borderRadius: "10px",
            display: "flex",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <ShieldCheck size={20} color="#398FC5" />
          <p
            style={{
              color: "#668195",
              fontSize: "11px",
              lineHeight: 1.6,
              margin: 0,
            }}
          >
            <strong style={{ color: "#173451" }}>Independent workspace:</strong>{" "}
            This team directory belongs exclusively to Office Cleaning
            Management and is separate from Airbnb Cleaning personnel.
          </p>
        </div>
      </main>

      {modalOpen && (
        <div
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            background: "rgba(15, 35, 52, .48)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: "18px",
            overflowY: "auto",
          }}
        >
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: "15px",
              width: "100%",
              maxWidth: "570px",
              maxHeight: "92vh",
              overflowY: "auto",
              boxShadow: "0 20px 60px rgba(12,35,54,.2)",
            }}
          >
            <div
              style={{
                padding: "21px 24px",
                borderBottom: "1px solid #EDF1F4",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <h2
                  style={{
                    margin: "0 0 5px",
                    fontSize: "17px",
                    color: "#173451",
                  }}
                >
                  {editingMember ? "Edit Team Member" : "Add New Cleaner"}
                </h2>
                <p style={{ margin: 0, fontSize: "11px", color: "#91A2AE" }}>
                  Enter the team member's information below.
                </p>
              </div>

              <button
                onClick={closeModal}
                disabled={saving}
                aria-label="Close form"
                style={{
                  border: "none",
                  background: "#F2F6F8",
                  borderRadius: "8px",
                  padding: "8px",
                  cursor: "pointer",
                  color: "#647D90",
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ padding: "23px 24px" }}>
              {error && (
                <div
                  style={{
                    padding: "11px 13px",
                    background: "#FFF0EF",
                    color: "#B54742",
                    borderRadius: "8px",
                    fontSize: "11px",
                    marginBottom: "16px",
                  }}
                >
                  {error}
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: "16px",
                }}
              >
                <label style={{ fontSize: "11px", color: "#647D90" }}>
                  Full Name *
                  <input
                    required
                    maxLength={150}
                    value={form.full_name}
                    onChange={(e) => updateField("full_name", e.target.value)}
                    placeholder="Enter full name"
                    style={{ ...inputStyle, marginTop: "7px" }}
                  />
                </label>

                <label style={{ fontSize: "11px", color: "#647D90" }}>
                  Email Address
                  <input
                    type="email"
                    maxLength={254}
                    value={form.email}
                    onChange={(e) => updateField("email", e.target.value)}
                    placeholder="name@example.com"
                    style={{ ...inputStyle, marginTop: "7px" }}
                  />
                </label>

                <label style={{ fontSize: "11px", color: "#647D90" }}>
                  Phone Number
                  <input
                    type="tel"
                    maxLength={40}
                    value={form.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    placeholder="Enter phone number"
                    style={{ ...inputStyle, marginTop: "7px" }}
                  />
                </label>

                <label style={{ fontSize: "11px", color: "#647D90" }}>
                  Position
                  <select
                    value={form.position}
                    onChange={(e) => updateField("position", e.target.value)}
                    style={{ ...inputStyle, marginTop: "7px" }}
                  >
                    <option value="Cleaner">Cleaner</option>
                    <option value="Team Leader">Team Leader</option>
                    <option value="Supervisor">Supervisor</option>
                    <option value="Quality Inspector">Quality Inspector</option>
                    <option value="Other">Other</option>
                  </select>
                </label>

                <label
                  style={{
                    fontSize: "11px",
                    color: "#647D90",
                    gridColumn: "1 / -1",
                  }}
                >
                  Address
                  <input
                    maxLength={300}
                    value={form.address}
                    onChange={(e) => updateField("address", e.target.value)}
                    placeholder="Enter home address"
                    style={{ ...inputStyle, marginTop: "7px" }}
                  />
                </label>

                <label
                  style={{
                    fontSize: "11px",
                    color: "#647D90",
                    gridColumn: "1 / -1",
                  }}
                >
                  Hire Date
                  <input
                    type="date"
                    value={form.hire_date}
                    onChange={(e) => updateField("hire_date", e.target.value)}
                    style={{ ...inputStyle, marginTop: "7px" }}
                  />
                </label>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "9px",
                  marginTop: "25px",
                  paddingTop: "18px",
                  borderTop: "1px solid #EDF1F4",
                }}
              >
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  style={{
                    padding: "11px 17px",
                    background: "#FFFFFF",
                    border: "1px solid #DCE5EC",
                    borderRadius: "8px",
                    color: "#647D90",
                    fontSize: "11px",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  style={{
                    padding: "11px 18px",
                    background: saving ? "#8AB8D5" : "#398FC5",
                    border: "none",
                    borderRadius: "8px",
                    color: "#FFFFFF",
                    fontSize: "11px",
                    fontWeight: 700,
                    cursor: saving ? "wait" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  {saving && <Loader2 size={14} />}
                  {saving
                    ? "Saving..."
                    : editingMember
                      ? "Save Changes"
                      : "Add Cleaner"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style jsx global>{`
        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        @media (max-width: 850px) {
          .office-sidebar {
            transform: translateX(-100%);
            transition: transform 0.2s ease;
          }

          .office-sidebar:has(+ .office-main) {
            transform: translateX(-100%);
          }

          .office-main {
            margin-left: 0 !important;
            padding: 22px 18px 40px !important;
          }

          .mobile-menu {
            display: grid !important;
            place-items: center;
          }
        }
      `}</style>
    </div>
  );
}
