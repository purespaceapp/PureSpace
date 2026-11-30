
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Plus,
  Search,
  Users,
  Mail,
  Phone,
  MapPin,
  X,
  Loader2,
  RefreshCw,
  UserRound,
} from "lucide-react";
import Link from "next/link";

type OfficeClient = {
  id: string;
  contact_name: string;
  company_name: string;
  email: string;
  is_active: boolean;
  created_at?: string;
};

const navy = "#173451";
const blue = "#3698D4";
const turquoise = "#2EAAA5";
const pale = "#EDF4F8";

export default function OfficeClientsPage() {
  const [clients, setClients] = useState<OfficeClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    contact_name: "",
    company_name: "",
    email: "",
    password: "",
  });

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/office-cleaning-management/clients");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load clients.");
      }

      setClients(data.clients || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/office-cleaning-management/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not create the client.");
      }

      setSuccess("Client successfully registered.");
      setForm({
        contact_name: "",
        company_name: "",
        email: "",
        password: "",
      });
      setShowForm(false);
      await loadClients();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredClients = clients.filter((client) => {
    const term = search.toLowerCase();
    return (
      client.company_name?.toLowerCase().includes(term) ||
      client.contact_name?.toLowerCase().includes(term) ||
      client.email?.toLowerCase().includes(term)
    );
  });

  const activeCount = clients.filter((client) => client.is_active).length;

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "12px 14px",
    border: "1px solid #D8E4EC",
    borderRadius: 9,
    fontSize: 14,
    color: navy,
    outline: "none",
    background: "#fff",
    boxSizing: "border-box",
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: 13,
    fontWeight: 700,
    color: navy,
    marginBottom: 7,
  };

  return (
    <div style={{ minHeight: "100vh", background: pale, color: navy }}>
      <header
        style={{
          background: "#fff",
          borderBottom: "1px solid #DCE7EE",
          padding: "22px 34px",
        }}
      >
        <Link
          href="/office-cleaning-management/dashboard"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            color: "#6B8498",
            textDecoration: "none",
            fontSize: 13,
            fontWeight: 600,
            marginBottom: 12,
          }}
        >
          <ArrowLeft size={16} />
          Back to Dashboard
        </Link>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 16,
          }}
        >
          <div>
            <div
              style={{
                color: turquoise,
                fontSize: 12,
                fontWeight: 800,
                letterSpacing: 2,
                marginBottom: 7,
              }}
            >
              OFFICE CLEANING / CLIENTS
            </div>
            <h1 style={{ fontSize: 27, margin: 0, fontWeight: 800 }}>
              Clients & Properties
            </h1>
            <p style={{ color: "#71899C", fontSize: 14, margin: "7px 0 0" }}>
              Manage your office cleaning clients and their information.
            </p>
          </div>

          <button
            onClick={() => {
              setError("");
              setSuccess("");
              setShowForm(true);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              background: blue,
              color: "#fff",
              border: 0,
              borderRadius: 9,
              padding: "13px 19px",
              fontWeight: 700,
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            <Plus size={18} />
            Add New Client
          </button>
        </div>
      </header>

      <main style={{ padding: "30px 34px", maxWidth: 1500, margin: "0 auto" }}>
        {error && (
          <div
            style={{
              background: "#FFF1F0",
              color: "#B42318",
              padding: 14,
              borderRadius: 9,
              marginBottom: 20,
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}

        {success && (
          <div
            style={{
              background: "#E8F7F3",
              color: "#167C69",
              padding: 14,
              borderRadius: 9,
              marginBottom: 20,
              fontSize: 13,
            }}
          >
            {success}
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 18,
            marginBottom: 26,
          }}
        >
          <div style={statCard}>
            <div style={statIcon}>
              <Users size={22} color={blue} />
            </div>
            <p style={statLabel}>Total Clients</p>
            <strong style={statNumber}>{loading ? "—" : clients.length}</strong>
            <span style={statHint}>Registered office clients</span>
          </div>

          <div style={statCard}>
            <div style={{ ...statIcon, background: "#E4F6F3" }}>
              <Building2 size={22} color={turquoise} />
            </div>
            <p style={statLabel}>Active Clients</p>
            <strong style={statNumber}>
              {loading ? "—" : activeCount}
            </strong>
            <span style={statHint}>Currently active accounts</span>
          </div>
        </div>

        <section
          style={{
            background: "#fff",
            border: "1px solid #DCE7EE",
            borderRadius: 15,
            overflow: "hidden",
            boxShadow: "0 3px 12px rgba(23,52,81,0.04)",
          }}
        >
          <div
            style={{
              padding: "21px 24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 15,
              borderBottom: "1px solid #E5EDF2",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                Client Directory
              </h2>
              <p style={{ margin: "6px 0 0", color: "#8196A7", fontSize: 13 }}>
                All office cleaning clients registered in the system
              </p>
            </div>

            <div style={{ display: "flex", gap: 9 }}>
              <div style={{ position: "relative" }}>
                <Search
                  size={17}
                  color="#8BA0B0"
                  style={{
                    position: "absolute",
                    left: 12,
                    top: 12,
                  }}
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search clients..."
                  style={{
                    ...inputStyle,
                    width: 230,
                    paddingLeft: 38,
                  }}
                />
              </div>

              <button
                onClick={loadClients}
                title="Refresh clients"
                style={iconButton}
              >
                <RefreshCw size={17} />
              </button>
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                minWidth: 700,
              }}
            >
              <thead>
                <tr style={{ background: "#F2F7FA" }}>
                  {["CLIENT / COMPANY", "CONTACT PERSON", "EMAIL", "STATUS"].map(
                    (heading) => (
                      <th
                        key={heading}
                        style={{
                          textAlign: "left",
                          padding: "16px 22px",
                          fontSize: 11,
                          letterSpacing: 0.7,
                          color: "#71899C",
                          fontWeight: 800,
                        }}
                      >
                        {heading}
                      </th>
                    )
                  )}
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} style={emptyCell}>
                      <Loader2
                        size={25}
                        color={blue}
                        style={{ animation: "spin 1s linear infinite" }}
                      />
                      <p>Loading clients...</p>
                    </td>
                  </tr>
                ) : filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={emptyCell}>
                      <div
                        style={{
                          width: 55,
                          height: 55,
                          borderRadius: 14,
                          background: "#EAF4FA",
                          display: "grid",
                          placeItems: "center",
                          margin: "0 auto 12px",
                        }}
                      >
                        <Building2 size={25} color={blue} />
                      </div>
                      <strong style={{ color: navy, fontSize: 15 }}>
                        {search ? "No clients found" : "No clients registered yet"}
                      </strong>
                      <p style={{ color: "#8A9EAD", fontSize: 13 }}>
                        {search
                          ? "Try another search term."
                          : "Add your first office cleaning client to get started."}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((client) => (
                    <tr
                      key={client.id}
                      style={{ borderTop: "1px solid #EDF2F5" }}
                    >
                      <td style={cellStyle}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 11,
                          }}
                        >
                          <div style={avatarStyle}>
                            <Building2 size={18} color={blue} />
                          </div>
                          <strong>{client.company_name}</strong>
                        </div>
                      </td>
                      <td style={cellStyle}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <UserRound size={16} color="#8BA0B0" />
                          {client.contact_name}
                        </div>
                      </td>
                      <td style={cellStyle}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <Mail size={15} color="#8BA0B0" />
                          {client.email}
                        </div>
                      </td>
                      <td style={cellStyle}>
                        <span
                          style={{
                            background: client.is_active ? "#E6F6F1" : "#F1F3F5",
                            color: client.is_active ? "#16856F" : "#758493",
                            padding: "6px 11px",
                            borderRadius: 20,
                            fontSize: 11,
                            fontWeight: 800,
                          }}
                        >
                          {client.is_active ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div
          style={{
            display: "flex",
            gap: 9,
            alignItems: "center",
            color: "#8297A7",
            fontSize: 12,
            marginTop: 17,
          }}
        >
          <MapPin size={15} />
          Property management will be added to this workspace next.
        </div>
      </main>

      {showForm && (
        <div
          onClick={() => !saving && setShowForm(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,35,54,0.48)",
            zIndex: 50,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: 18,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 510,
              background: "#fff",
              borderRadius: 16,
              padding: 27,
              boxShadow: "0 15px 50px rgba(0,0,0,0.18)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 23,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 21, fontWeight: 800 }}>
                  Add New Client
                </h2>
                <p style={{ color: "#8196A7", fontSize: 13, margin: "6px 0 0" }}>
                  Create an office cleaning client account
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
                disabled={saving}
                style={iconButton}
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Company Name *</label>
                <input
                  required
                  value={form.company_name}
                  onChange={(e) =>
                    setForm({ ...form, company_name: e.target.value })
                  }
                  placeholder="Enter company name"
                  style={inputStyle}
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Contact Person *</label>
                <input
                  required
                  value={form.contact_name}
                  onChange={(e) =>
                    setForm({ ...form, contact_name: e.target.value })
                  }
                  placeholder="Full name"
                  style={inputStyle}
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Email Address *</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) =>
                    setForm({ ...form, email: e.target.value })
                  }
                  placeholder="contact@company.com"
                  style={inputStyle}
                />
              </div>

              <div style={{ marginBottom: 23 }}>
                <label style={labelStyle}>Temporary Password *</label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  placeholder="At least 8 characters"
                  style={inputStyle}
                />
                <p style={{ color: "#8196A7", fontSize: 11, margin: "6px 0 0" }}>
                  The client will use this password to access their portal.
                </p>
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowForm(false)}
                  style={{
                    flex: 1,
                    padding: 13,
                    border: "1px solid #D8E4EC",
                    background: "#fff",
                    color: navy,
                    borderRadius: 9,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{
                    flex: 1,
                    padding: 13,
                    border: 0,
                    background: blue,
                    color: "#fff",
                    borderRadius: 9,
                    fontWeight: 700,
                    cursor: saving ? "wait" : "pointer",
                  }}
                >
                  {saving ? "Saving..." : "Create Client"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style jsx global>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        input:focus {
          border-color: ${blue} !important;
          box-shadow: 0 0 0 3px rgba(54, 152, 212, 0.12);
        }
        tbody tr:hover {
          background: #FAFCFD;
        }
      `}</style>
    </div>
  );
}

const statCard: React.CSSProperties = {
  background: "#fff",
  border: "1px solid #DCE7EE",
  borderRadius: 14,
  padding: 22,
  boxShadow: "0 3px 12px rgba(23,52,81,0.04)",
};

const statIcon: React.CSSProperties = {
  width: 45,
  height: 45,
  borderRadius: 12,
  background: "#EAF4FA",
  display: "grid",
  placeItems: "center",
};

const statLabel: React.CSSProperties = {
  color: "#71899C",
  fontSize: 13,
  margin: "17px 0 5px",
};

const statNumber: React.CSSProperties = {
  display: "block",
  color: "#173451",
  fontSize: 29,
  fontWeight: 800,
};

const statHint: React.CSSProperties = {
  display: "block",
  color: "#91A3B1",
  fontSize: 12,
  marginTop: 8,
};

const iconButton: React.CSSProperties = {
  width: 42,
  height: 42,
  display: "grid",
  placeItems: "center",
  border: "1px solid #DCE7EE",
  background: "#fff",
  color: "#71899C",
  borderRadius: 9,
  cursor: "pointer",
};

const emptyCell: React.CSSProperties = {
  padding: "55px 20px",
  textAlign: "center",
  color: "#8196A7",
  fontSize: 13,
};

const cellStyle: React.CSSProperties = {
  padding: "17px 22px",
  fontSize: 13,
  color: "#526D82",
};

const avatarStyle: React.CSSProperties = {
  width: 36,
  height: 36,
  borderRadius: 10,
  background: "#EAF4FA",
  display: "grid",
  placeItems: "center",
};
