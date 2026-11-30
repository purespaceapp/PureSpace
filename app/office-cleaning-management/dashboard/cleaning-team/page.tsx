
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BriefcaseBusiness,
  Users,
  CalendarDays,
  FileText,
  TrendingUp,
  Wallet,
  Check,
  Edit3,
  Loader2,
  LogOut,
  Menu,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
  UserRoundCheck,
  UserRoundX,
  X,
  Clock3,
  MapPin,
  ChevronRight,
  Filter,
  Sparkles,
  ClipboardList,
  LockKeyhole,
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
    icon: LayoutDashboard,
  },
  {
    label: "Clients & Properties",
    href: "/office-cleaning-management/dashboard/clients",
    icon: BriefcaseBusiness,
  },
  {
    label: "Team Directory",
    href: "/office-cleaning-management/dashboard/cleaning-team",
    icon: Users,
    active: true,
  },
];

const hrModules = [
  { label: "Attendance & Hours", icon: Clock3 },
  { label: "Employee Documents", icon: FileText },
  { label: "Performance", icon: TrendingUp },
  { label: "Payroll", icon: Wallet },
];

export default function CleaningTeamPage() {
  const router = useRouter();

  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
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

    return team.filter((member) => {
      const matchesSearch = [
        member.full_name,
        member.email ?? "",
        member.phone ?? "",
        member.position,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && member.is_active) ||
        (statusFilter === "inactive" && !member.is_active);

      return matchesSearch && matchesStatus;
    });
  }, [team, search, statusFilter]);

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
      setError(err instanceof Error ? err.message : "Something went wrong.");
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

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "12px 14px",
    border: "1px solid #D4E2EB",
    borderRadius: "9px",
    outline: "none",
    color: "#173451",
    fontSize: "13px",
    background: "#F8FBFD",
    marginTop: "7px",
  };

  return (
    <div className="hr-page">
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`hr-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-logo">
            <Image
              src="/images/logo.jpg"
              alt="PureSpace"
              width={65}
              height={65}
              priority
            />
          </div>
          <div>
            <p className="brand-name">PURESPACE</p>
            <p className="brand-subtitle">OFFICE CLEANING</p>
          </div>
        </div>

        <div className="sidebar-scroll">
          <p className="nav-heading">WORKSPACE</p>

          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`nav-link ${item.active ? "nav-active" : ""}`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {item.active && <span className="active-dot" />}
              </Link>
            );
          })}

          <div className="sidebar-divider" />

          <p className="nav-heading">HUMAN RESOURCES</p>

          {hrModules.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.label}
                className="nav-link nav-disabled"
                title="This module will be available in a future update."
              >
                <Icon size={18} />
                <span>{item.label}</span>
                <LockKeyhole size={12} className="soon-icon" />
              </div>
            );
          })}

          <div className="sidebar-divider" />

          <div className="sidebar-note">
            <ShieldCheck size={19} />
            <div>
              <strong>Private workspace</strong>
              <p>Office Cleaning personnel management.</p>
            </div>
          </div>
        </div>

        <div className="sidebar-logout">
          <LogoutButton />
        </div>

        <div className="sidebar-footer">PURESPACE · OFFICE DIVISION</div>
      </aside>

      <main className="hr-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <div>
              <p className="breadcrumb">
                Office Cleaning / Human Resources / Team Directory
              </p>
              <h1>Cleaning Team</h1>
            </div>
          </div>

          <div className="workspace-label">
            <ShieldCheck size={17} />
            Management Workspace
          </div>
        </header>

        <div className="page-content">
          <section className="page-intro">
            <div>
              <div className="eyebrow">
                <span />
                HUMAN RESOURCES
              </div>
              <h2>Team Directory</h2>
              <p>
                Manage your people, employee information and team status
                from one place.
              </p>
            </div>

            <button className="primary-button" onClick={openNewMemberModal}>
              <Plus size={17} />
              Add New Cleaner
            </button>
          </section>

          {error && !modalOpen && (
            <div className="alert alert-error">
              {error}
            </div>
          )}

          {success && (
            <div className="alert alert-success">
              <Check size={17} />
              <span>{success}</span>
              <button onClick={() => setSuccess("")} aria-label="Dismiss">
                <X size={16} />
              </button>
            </div>
          )}

          <section className="stats-grid">
            <div className="stat-card stat-total">
              <div className="stat-top">
                <span>Total Team Members</span>
                <div className="stat-icon">
                  <Users size={21} />
                </div>
              </div>
              <strong>{loading ? "—" : team.length}</strong>
              <small>Registered personnel</small>
              <div className="stat-line" />
            </div>

            <div className="stat-card stat-active">
              <div className="stat-top">
                <span>Active Cleaners</span>
                <div className="stat-icon">
                  <UserRoundCheck size={21} />
                </div>
              </div>
              <strong>{loading ? "—" : activeCount}</strong>
              <small>Currently active</small>
              <div className="stat-line" />
            </div>

            <div className="stat-card stat-inactive">
              <div className="stat-top">
                <span>Inactive Members</span>
                <div className="stat-icon">
                  <UserRoundX size={21} />
                </div>
              </div>
              <strong>{loading ? "—" : inactiveCount}</strong>
              <small>Not currently active</small>
              <div className="stat-line" />
            </div>
          </section>

          <section className="directory-card">
            <div className="directory-header">
              <div>
                <div className="section-title-row">
                  <div className="section-icon">
                    <Users size={19} />
                  </div>
                  <h3>Team Members</h3>
                </div>
                <p>All registered Office Cleaning personnel</p>
              </div>

              <div className="directory-tools">
                <div className="search-box">
                  <Search size={16} />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by name, email or phone..."
                  />
                  {search && (
                    <button
                      onClick={() => setSearch("")}
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className="filter-box">
                  <Filter size={15} />
                  <select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    aria-label="Filter team members by status"
                  >
                    <option value="all">All members</option>
                    <option value="active">Active only</option>
                    <option value="inactive">Inactive only</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>TEAM MEMBER</th>
                    <th>CONTACT INFORMATION</th>
                    <th>POSITION</th>
                    <th>HIRE DATE</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="empty-cell">
                        <Loader2 className="loading-icon" size={25} />
                        <p>Loading team members...</p>
                      </td>
                    </tr>
                  ) : filteredTeam.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-cell">
                        <div className="empty-icon">
                          <Users size={25} />
                        </div>
                        <strong>
                          {search || statusFilter !== "all"
                            ? "No matching team members"
                            : "Your team is waiting to grow"}
                        </strong>
                        <p>
                          {search || statusFilter !== "all"
                            ? "Try changing your search or filters."
                            : "Add your first cleaner to start building your team."}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredTeam.map((member) => (
                      <tr key={member.id}>
                        <td>
                          <div className="member-cell">
                            <div className="member-avatar">
                              {member.full_name
                                .split(" ")
                                .slice(0, 2)
                                .map((part) => part.charAt(0).toUpperCase())
                                .join("")}
                            </div>
                            <div>
                              <strong>{member.full_name}</strong>
                              <small>Office Cleaning Team</small>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div className="contact-cell">
                            {member.email && (
                              <span>{member.email}</span>
                            )}
                            {member.phone && (
                              <small>
                                <Phone size={12} />
                                {member.phone}
                              </small>
                            )}
                            {!member.email && !member.phone && "—"}
                          </div>
                        </td>

                        <td>
                          <span className="position-pill">
                            {member.position}
                          </span>
                        </td>

                        <td>
                          <span className="date-cell">
                            {member.hire_date
                              ? new Date(
                                  `${member.hire_date}T12:00:00`
                                ).toLocaleDateString("en-CA")
                              : "—"}
                          </span>
                        </td>

                        <td>
                          <span
                            className={`status-pill ${
                              member.is_active ? "status-active" : "status-inactive"
                            }`}
                          >
                            <span />
                            {member.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td>
                          <div className="action-buttons">
                            <button
                              onClick={() => openEditModal(member)}
                              title="Edit team member"
                              className="action-edit"
                            >
                              <Edit3 size={15} />
                            </button>

                            <button
                              onClick={() => toggleStatus(member)}
                              title={
                                member.is_active ? "Deactivate" : "Activate"
                              }
                              className={
                                member.is_active
                                  ? "action-deactivate"
                                  : "action-activate"
                              }
                            >
                              {member.is_active ? (
                                <UserRoundX size={15} />
                              ) : (
                                <UserRoundCheck size={15} />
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

            <div className="table-footer">
              <span>
                Showing {loading ? "—" : filteredTeam.length} of{" "}
                {loading ? "—" : team.length} team members
              </span>
              <button onClick={loadTeam} disabled={loading}>
                Refresh directory
              </button>
            </div>
          </section>

          <section className="quick-modules">
            <div className="quick-heading">
              <div>
                <div className="eyebrow">
                  <Sparkles size={14} />
                  TEAM MANAGEMENT
                </div>
                <h3>Human Resources Tools</h3>
                <p>Additional tools for managing your cleaning team.</p>
              </div>
            </div>

            <div className="module-grid">
              {hrModules.map((module) => {
                const Icon = module.icon;

                return (
                  <div className="module-card" key={module.label}>
                    <div className="module-icon">
                      <Icon size={20} />
                    </div>
                    <div>
                      <strong>{module.label}</strong>
                      <small>Coming soon</small>
                    </div>
                    <LockKeyhole size={15} className="module-lock" />
                  </div>
                );
              })}
            </div>
          </section>

          <div className="independent-note">
            <ShieldCheck size={20} />
            <p>
              <strong>Independent Office Cleaning workspace.</strong>{" "}
              This team directory is separate from Airbnb Cleaning personnel
              and its management system.
            </p>
          </div>

          <footer className="page-footer">
            <span>PURESPACE OFFICE CLEANING</span>
            <span>HUMAN RESOURCES · TEAM DIRECTORY</span>
          </footer>
        </div>
      </main>

      {modalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <div className="eyebrow">
                  <Users size={14} />
                  TEAM DIRECTORY
                </div>
                <h2>
                  {editingMember ? "Edit Team Member" : "Add New Cleaner"}
                </h2>
                <p>Enter the employee information below.</p>
              </div>

              <button
                onClick={closeModal}
                disabled={saving}
                className="modal-close"
                aria-label="Close form"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form">
              {error && <div className="alert alert-error">{error}</div>}

              <div className="form-grid">
                <label>
                  Full Name *
                  <input
                    required
                    maxLength={150}
                    value={form.full_name}
                    onChange={(e) => updateField("full_name", e.target.value)}
                    placeholder="Enter full name"
                    style={inputStyle}
                  />
                </label>

                <label>
                  Email Address
                  <input
                    type="email"
                    maxLength={254}
                    value={form.email}
                    onChange={(e) => updateField("email", e.target.value)}
                    placeholder="name@example.com"
                    style={inputStyle}
                  />
                </label>

                <label>
                  Phone Number
                  <input
                    type="tel"
                    maxLength={40}
                    value={form.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    placeholder="Enter phone number"
                    style={inputStyle}
                  />
                </label>

                <label>
                  Position
                  <select
                    value={form.position}
                    onChange={(e) => updateField("position", e.target.value)}
                    style={inputStyle}
                  >
                    <option value="Cleaner">Cleaner</option>
                    <option value="Team Leader">Team Leader</option>
                    <option value="Supervisor">Supervisor</option>
                    <option value="Quality Inspector">Quality Inspector</option>
                    <option value="Other">Other</option>
                  </select>
                </label>

                <label className="form-full">
                  Address
                  <input
                    maxLength={300}
                    value={form.address}
                    onChange={(e) => updateField("address", e.target.value)}
                    placeholder="Enter home address"
                    style={inputStyle}
                  />
                </label>

                <label className="form-full">
                  Hire Date
                  <input
                    type="date"
                    value={form.hire_date}
                    onChange={(e) => updateField("hire_date", e.target.value)}
                    style={inputStyle}
                  />
                </label>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="secondary-button"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="primary-button"
                >
                  {saving ? (
                    <Loader2 className="loading-icon" size={15} />
                  ) : (
                    <Check size={16} />
                  )}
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
        @import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap");

        * {
          box-sizing: border-box;
        }

        .hr-page {
          --navy: #173451;
          --blue: #3698d4;
          --turquoise: #2eaaa5;
          --pale: #eaf3f8;
          min-height: 100vh;
          display: flex;
          background: #eaf2f7;
          color: var(--navy);
          font-family: "Inter", Arial, sans-serif;
        }

        .hr-sidebar {
          width: 265px;
          flex-shrink: 0;
          position: fixed;
          inset: 0 auto 0 0;
          z-index: 30;
          display: flex;
          flex-direction: column;
          color: white;
          background: linear-gradient(180deg, #173451 0%, #102b43 100%);
          box-shadow: 8px 0 28px rgba(16, 43, 67, 0.08);
        }

        .brand {
          min-height: 112px;
          padding: 22px 21px;
          display: flex;
          align-items: center;
          gap: 13px;
          border-bottom: 1px solid rgba(255,255,255,.10);
        }

        .brand-logo {
          width: 62px;
          height: 62px;
          display: grid;
          place-items: center;
          overflow: hidden;
          border-radius: 15px;
          background: white;
        }

        .brand-logo img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }

        .brand-name {
          margin: 0;
          font-size: 15px;
          font-weight: 800;
          letter-spacing: 1.2px;
          color: white;
        }

        .brand-subtitle {
          margin: 5px 0 0;
          color: #75d4ce;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 1.6px;
        }

        .sidebar-scroll {
          flex: 1;
          overflow-y: auto;
          padding: 25px 14px;
        }

        .nav-heading {
          margin: 0 11px 13px;
          color: #8eafc4;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.7px;
        }

        .nav-link {
          min-height: 46px;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 0 13px;
          margin-bottom: 6px;
          border-radius: 10px;
          color: #c0d2df;
          text-decoration: none;
          font-size: 12px;
          font-weight: 600;
          transition: .18s ease;
        }

        .nav-link:hover {
          background: rgba(255,255,255,.08);
          color: white;
        }

        .nav-active {
          color: white;
          background: linear-gradient(100deg, #285775, #2b6078);
          border: 1px solid rgba(111,211,205,.18);
          box-shadow: 0 6px 18px rgba(0,0,0,.08);
        }

        .nav-active svg {
          color: #7de0d8;
        }

        .active-dot {
          width: 7px;
          height: 7px;
          margin-left: auto;
          border-radius: 50%;
          background: #71d4cd;
          box-shadow: 0 0 0 4px rgba(113,212,205,.12);
        }

        .sidebar-divider {
          height: 1px;
          margin: 23px 8px;
          background: rgba(255,255,255,.10);
        }

        .nav-disabled {
          color: #91a9ba;
          cursor: not-allowed;
          opacity: .75;
        }

        .soon-icon {
          margin-left: auto;
          color: #70c9c5;
        }

        .sidebar-note {
          display: flex;
          gap: 11px;
          padding: 14px;
          border: 1px solid rgba(117,212,206,.18);
          border-radius: 11px;
          background: rgba(46,170,165,.10);
          color: #78d8d1;
        }

        .sidebar-note strong {
          font-size: 11px;
          color: white;
        }

        .sidebar-note p {
          margin: 5px 0 0;
          color: #aac4d2;
          font-size: 10px;
          line-height: 1.5;
        }

        .sidebar-logout {
          padding: 15px;
          border-top: 1px solid rgba(255,255,255,.10);
        }

        .sidebar-footer {
          padding: 0 20px 18px;
          color: #7899ae;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 1.1px;
        }

        .hr-main {
          width: calc(100% - 265px);
          min-width: 0;
          margin-left: 265px;
        }

        .topbar {
          min-height: 91px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          padding: 17px 38px;
          border-bottom: 1px solid #dce8ef;
          background: rgba(255,255,255,.82);
        }

        .topbar-left {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .breadcrumb {
          margin: 0 0 6px;
          color: #8198aa;
          font-size: 10px;
        }

        .topbar h1 {
          margin: 0;
          font-size: 23px;
          font-weight: 800;
          letter-spacing: -.6px;
          color: var(--navy);
        }

        .workspace-label {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #648195;
          font-size: 11px;
          font-weight: 600;
        }

        .workspace-label svg {
          color: var(--turquoise);
        }

        .page-content {
          max-width: 1600px;
          margin: auto;
          padding: 34px 38px 48px;
        }

        .page-intro {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          flex-wrap: wrap;
          gap: 18px;
          margin-bottom: 26px;
        }

        .eyebrow {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 10px;
          color: #239b9d;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.8px;
        }

        .eyebrow > span {
          width: 19px;
          height: 5px;
          border-radius: 5px;
          background: var(--turquoise);
        }

        .page-intro h2 {
          margin: 0;
          color: var(--navy);
          font-size: 26px;
          font-weight: 800;
          letter-spacing: -.7px;
        }

        .page-intro p {
          margin: 8px 0 0;
          color: #748da0;
          font-size: 12px;
          line-height: 1.6;
        }

        .primary-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          padding: 12px 18px;
          border: 0;
          border-radius: 9px;
          background: linear-gradient(110deg, #3698d4, #2588c2);
          color: white;
          font-family: inherit;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 5px 14px rgba(54,152,212,.20);
          transition: .18s ease;
        }

        .primary-button:hover {
          transform: translateY(-1px);
          box-shadow: 0 8px 18px rgba(54,152,212,.28);
        }

        .primary-button:disabled {
          opacity: .65;
          cursor: wait;
          transform: none;
        }

        .alert {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 18px;
          padding: 13px 16px;
          border-radius: 10px;
          font-size: 12px;
        }

        .alert-error {
          background: #fff0ef;
          color: #b54742;
        }

        .alert-success {
          background: #e4f5ef;
          color: #247d70;
          border: 1px solid #ccebe1;
        }

        .alert-success button {
          margin-left: auto;
          border: 0;
          background: transparent;
          color: inherit;
          cursor: pointer;
        }

        .stats-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 17px;
          margin-bottom: 24px;
        }

        .stat-card {
          position: relative;
          overflow: hidden;
          min-height: 153px;
          padding: 20px 21px;
          border: 1px solid #dce8ef;
          border-radius: 15px;
          background: linear-gradient(145deg, #fff, #f7fbfd);
          box-shadow: 0 7px 22px rgba(23,52,81,.045);
        }

        .stat-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          color: #748da0;
          font-size: 11px;
          font-weight: 600;
        }

        .stat-icon {
          width: 42px;
          height: 42px;
          display: grid;
          place-items: center;
          border-radius: 12px;
        }

        .stat-card strong {
          display: block;
          margin-top: 9px;
          color: var(--navy);
          font-size: 29px;
          font-weight: 800;
          letter-spacing: -1px;
        }

        .stat-card small {
          display: block;
          margin-top: 3px;
          color: #91a5b4;
          font-size: 10px;
        }

        .stat-line {
          position: absolute;
          bottom: 0;
          left: 21px;
          width: 45px;
          height: 4px;
          border-radius: 5px 5px 0 0;
        }

        .stat-total .stat-icon {
          color: #3698d4;
          background: #e5f2fa;
        }

        .stat-total .stat-line {
          background: #3698d4;
        }

        .stat-active .stat-icon {
          color: #249f9d;
          background: #e2f5f1;
        }

        .stat-active .stat-line {
          background: #2eaaa5;
        }

        .stat-inactive .stat-icon {
          color: #d18d4e;
          background: #fff2e5;
        }

        .stat-inactive .stat-line {
          background: #d69a55;
        }

        .directory-card {
          overflow: hidden;
          border: 1px solid #d8e6ee;
          border-radius: 15px;
          background: white;
          box-shadow: 0 8px 25px rgba(23,52,81,.045);
        }

        .directory-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 18px;
          padding: 21px 23px;
          border-bottom: 1px solid #e3edf2;
          background: linear-gradient(100deg, #fff, #f6fafc);
        }

        .section-title-row {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .section-icon {
          width: 37px;
          height: 37px;
          display: grid;
          place-items: center;
          border-radius: 10px;
          background: #e3f4f2;
          color: #269f9d;
        }

        .directory-header h3 {
          margin: 0;
          color: var(--navy);
          font-size: 15px;
          font-weight: 800;
        }

        .directory-header p {
          margin: 7px 0 0 47px;
          color: #879eae;
          font-size: 10px;
        }

        .directory-tools {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 9px;
        }

        .search-box,
        .filter-box {
          min-height: 39px;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 0 11px;
          border: 1px solid #d9e5ec;
          border-radius: 8px;
          background: white;
          color: #7992a4;
        }

        .search-box {
          width: 265px;
        }

        .search-box input {
          width: 100%;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          color: var(--navy);
          font: inherit;
          font-size: 10px;
        }

        .search-box button {
          display: grid;
          place-items: center;
          border: 0;
          background: transparent;
          color: #8299a9;
          cursor: pointer;
        }

        .filter-box select {
          border: 0;
          outline: 0;
          background: transparent;
          color: #536f83;
          font-family: inherit;
          font-size: 10px;
          cursor: pointer;
        }

        .table-wrap {
          overflow-x: auto;
        }

        table {
          width: 100%;
          min-width: 900px;
          border-collapse: collapse;
          text-align: left;
        }

        thead {
          background: #eaf2f7;
        }

        th {
          padding: 14px 16px;
          color: #55748a;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: .9px;
          white-space: nowrap;
        }

        td {
          padding: 15px 16px;
          border-top: 1px solid #eaf0f4;
          color: #617d91;
          font-size: 11px;
        }

        tbody tr {
          transition: background .15s ease;
        }

        tbody tr:hover {
          background: #f5fafc;
        }

        .member-cell {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 175px;
        }

        .member-avatar {
          width: 39px;
          height: 39px;
          flex-shrink: 0;
          display: grid;
          place-items: center;
          border: 1px solid #cde8ed;
          border-radius: 12px;
          background: linear-gradient(145deg, #e3f3fa, #ddf3ef);
          color: #237e9e;
          font-size: 11px;
          font-weight: 800;
        }

        .member-cell strong {
          display: block;
          color: #173451;
          font-size: 11px;
          font-weight: 700;
        }

        .member-cell small {
          display: block;
          margin-top: 4px;
          color: #91a6b4;
          font-size: 9px;
        }

        .contact-cell span,
        .contact-cell small {
          display: flex;
          align-items: center;
          gap: 5px;
          white-space: nowrap;
        }

        .contact-cell small {
          margin-top: 5px;
          color: #91a6b4;
          font-size: 9px;
        }

        .position-pill {
          display: inline-block;
          padding: 6px 9px;
          border-radius: 6px;
          background: #edf4f8;
          color: #45677e;
          font-size: 10px;
          font-weight: 600;
        }

        .date-cell {
          white-space: nowrap;
          color: #6e8799;
        }

        .status-pill {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 7px 10px;
          border-radius: 30px;
          font-size: 10px;
          font-weight: 700;
        }

        .status-pill > span {
          width: 6px;
          height: 6px;
          border-radius: 50%;
        }

        .status-active {
          color: #258b7d;
          background: #e4f5ef;
        }

        .status-active > span {
          background: #2eaaa5;
        }

        .status-inactive {
          color: #7f8b95;
          background: #eff2f4;
        }

        .status-inactive > span {
          background: #9aa7af;
        }

        .action-buttons {
          display: flex;
          gap: 7px;
        }

        .action-buttons button {
          width: 32px;
          height: 32px;
          display: grid;
          place-items: center;
          border: 1px solid #dce7ed;
          border-radius: 8px;
          background: white;
          cursor: pointer;
          transition: .15s ease;
        }

        .action-edit {
          color: #3698d4;
        }

        .action-deactivate {
          color: #d18d4e;
        }

        .action-activate {
          color: #249f9d;
        }

        .action-buttons button:hover {
          background: #edf6fa;
          border-color: #9cc9d9;
        }

        .empty-cell {
          padding: 55px 20px;
          text-align: center;
        }

        .empty-icon {
          width: 53px;
          height: 53px;
          display: grid;
          place-items: center;
          margin: 0 auto 13px;
          border-radius: 16px;
          background: #eaf3f8;
          color: #3698d4;
        }

        .empty-cell strong {
          display: block;
          color: #34556e;
          font-size: 12px;
        }

        .empty-cell p {
          margin: 7px 0 0;
          color: #91a6b4;
          font-size: 10px;
        }

        .loading-icon {
          animation: hr-spin 1s linear infinite;
        }

        .table-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 13px 20px;
          border-top: 1px solid #e8eff3;
          background: #f8fbfd;
          color: #8ba1b0;
          font-size: 10px;
        }

        .table-footer button {
          border: 0;
          background: transparent;
          color: #278eaa;
          font-family: inherit;
          font-size: 10px;
          font-weight: 700;
          cursor: pointer;
        }

        .table-footer button:disabled {
          opacity: .5;
          cursor: wait;
        }

        .quick-modules {
          margin-top: 25px;
          padding: 21px;
          border: 1px solid #d8e6ee;
          border-radius: 15px;
          background: linear-gradient(130deg, #173451, #214e69);
          box-shadow: 0 8px 24px rgba(23,52,81,.09);
        }

        .quick-modules .eyebrow {
          color: #7bd5cf;
        }

        .quick-modules h3 {
          margin: 0;
          color: white;
          font-size: 16px;
          font-weight: 800;
        }

        .quick-modules p {
          margin: 6px 0 0;
          color: #b2c9d8;
          font-size: 10px;
        }

        .module-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          margin-top: 19px;
        }

        .module-card {
          min-height: 72px;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px;
          border: 1px solid rgba(255,255,255,.12);
          border-radius: 10px;
          background: rgba(255,255,255,.07);
        }

        .module-icon {
          width: 36px;
          height: 36px;
          flex-shrink: 0;
          display: grid;
          place-items: center;
          border-radius: 10px;
          background: rgba(46,170,165,.18);
          color: #7bd5cf;
        }

        .module-card strong {
          display: block;
          color: white;
          font-size: 10px;
          line-height: 1.5;
        }

        .module-card small {
          display: block;
          margin-top: 4px;
          color: #83c9c8;
          font-size: 9px;
        }

        .module-lock {
          margin-left: auto;
          flex-shrink: 0;
          color: #8eafc1;
        }

        .independent-note {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-top: 20px;
          padding: 15px 18px;
          border: 1px solid #d6e9ed;
          border-radius: 11px;
          background: #e2f0f5;
          color: #348aa2;
        }

        .independent-note p {
          margin: 0;
          color: #668397;
          font-size: 10px;
          line-height: 1.7;
        }

        .independent-note strong {
          color: #173451;
        }

        .page-footer {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          margin-top: 29px;
          padding-top: 16px;
          border-top: 1px solid #d8e5ed;
          color: #91a6b4;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 1px;
        }

        .modal-overlay {
          position: fixed;
          inset: 0;
          z-index: 100;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow-y: auto;
          padding: 18px;
          background: rgba(10,31,49,.66);
          backdrop-filter: blur(5px);
        }

        .modal-card {
          width: 100%;
          max-width: 590px;
          max-height: 92vh;
          overflow-y: auto;
          border: 1px solid #dce8ef;
          border-radius: 17px;
          background: #fff;
          box-shadow: 0 25px 80px rgba(0,0,0,.25);
        }

        .modal-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
          padding: 23px 25px;
          border-bottom: 1px solid #e5edf2;
          background: linear-gradient(110deg, #f4f9fc, #fff);
        }

        .modal-header h2 {
          margin: 0;
          color: #173451;
          font-size: 19px;
          font-weight: 800;
        }

        .modal-header p {
          margin: 6px 0 0;
          color: #879eae;
          font-size: 11px;
        }

        .modal-close {
          display: grid;
          place-items: center;
          width: 35px;
          height: 35px;
          border: 1px solid #dce7ed;
          border-radius: 9px;
          background: white;
          color: #637e91;
          cursor: pointer;
        }

        .modal-form {
          padding: 23px 25px;
        }

        .form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }

        .form-grid label {
          color: #58758a;
          font-size: 11px;
          font-weight: 600;
        }

        .form-full {
          grid-column: 1 / -1;
        }

        .modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          margin-top: 25px;
          padding-top: 19px;
          border-top: 1px solid #e8eff3;
        }

        .secondary-button {
          padding: 11px 17px;
          border: 1px solid #d6e3eb;
          border-radius: 9px;
          background: white;
          color: #607b8e;
          font-family: inherit;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }

        .mobile-menu {
          display: none;
          width: 39px;
          height: 39px;
          place-items: center;
          border: 1px solid #d9e5ec;
          border-radius: 9px;
          background: white;
          color: #173451;
          cursor: pointer;
        }

        .sidebar-overlay {
          display: none;
        }

        @keyframes hr-spin {
          to { transform: rotate(360deg); }
        }

        @media (max-width: 1150px) {
          .module-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .page-content {
            padding-right: 25px;
            padding-left: 25px;
          }

          .topbar {
            padding-right: 25px;
            padding-left: 25px;
          }
        }

        @media (max-width: 850px) {
          .hr-sidebar {
            transform: translateX(-100%);
            transition: transform .22s ease;
          }

          .hr-sidebar.sidebar-open {
            transform: translateX(0);
          }

          .sidebar-overlay {
            display: block;
            position: fixed;
            inset: 0;
            z-index: 25;
            background: rgba(8,27,43,.55);
          }

          .hr-main {
            width: 100%;
            margin-left: 0;
          }

          .mobile-menu {
            display: grid;
          }

          .stats-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 600px) {
          .topbar {
            min-height: 78px;
            padding: 13px 16px;
          }

          .topbar h1 {
            font-size: 19px;
          }

          .breadcrumb {
            font-size: 9px;
          }

          .workspace-label {
            display: none;
          }

          .page-content {
            padding: 24px 15px 35px;
          }

          .page-intro h2 {
            font-size: 22px;
          }

          .stats-grid {
            grid-template-columns: 1fr;
            gap: 11px;
          }

          .stat-card {
            min-height: 130px;
          }

          .directory-header {
            padding: 17px;
          }

          .directory-tools {
            width: 100%;
          }

          .search-box {
            width: 100%;
            flex: 1;
          }

          .filter-box {
            min-height: 39px;
          }

          .module-grid {
            grid-template-columns: 1fr;
          }

          .quick-modules {
            padding: 17px;
          }

          .form-grid {
            grid-template-columns: 1fr;
          }

          .form-full {
            grid-column: auto;
          }

          .modal-form,
          .modal-header {
            padding: 19px;
          }

          .page-footer {
            flex-direction: column;
          }
        }
      `}</style>
    </div>
  );
}
