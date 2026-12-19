"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Wallet, TrendingUp, TrendingDown, FileText, Users, Receipt,
  Plus, RefreshCw, Loader2, Search, CheckCircle2, AlertCircle, Clock,
  Pencil, Trash2, X, Save,
} from "lucide-react";
type Tab = "overview" | "invoices" | "client" | "cleaners" | "expenses";
type EditingPayment = {
  id: number;
  kind: "legacy" | "batch" | "cleaner";
  label: string;
  amount: string;
  paymentDate: string;
  paymentMethod: string;
  referenceNumber: string;
  notes: string;
};
type Invoice = {
  id: number;
  invoice_number?: string;
  property_name?: string;
  property_address?: string;
  total_due: number;
  total_paid: number;
  balance_due: number;
  calculated_payment_status: string;
  period_start?: string;
  period_end?: string;
};

type InvoiceGroup = {
  owner_id: number;
  owner_name: string;
  owner_email?: string;
  period_start: string;
  period_end: string;
  invoices: Invoice[];
  total_cleaning: number;
  total_expenses: number;
  total_due: number;
};

type ClientPaymentBatch = {
  id: number;
  owner_id: number;
  period_start: string;
  period_end: string;
  amount: number;
  payment_date: string;
  payment_method: string;
  reference_number?: string;
  proof_file_name?: string;
  proof_path?: string;
  notes?: string;
};

type Employee = { id: number; name: string; status?: string };

type ClientPayment = {
  id: number;
  invoice_id: number;
  amount: number;
  payment_date: string;
  payment_method: string;
  reference_number?: string;
  proof_file_name?: string;
  proof_path?: string;
  notes?: string;
};

type CleanerPayment = {
  id: number;
  employee_id: number;
  amount: number;
  payment_date: string;
  payment_method: string;
  reference_number?: string;
  proof_file_name?: string;
  proof_path?: string;
  employee?: Employee | null;
  notes?: string;
};

type Expense = {
  id: number;
  category: string;
  description: string;
  vendor?: string;
  amount: number;
  expense_date: string;
  payment_method?: string;
  proof_file_name?: string;
  proof_path?: string;
};

type AccountingData = {
  overview: {
    total_invoiced: number;
    total_received: number;
    total_cleaner_payments: number;
    total_expenses: number;
    outstanding_invoices: number;
    net_balance: number;
    invoice_count: number;
    client_payment_count: number;
    cleaner_payment_count: number;
    expense_count: number;
  };
  invoices: Invoice[];
  invoice_groups: InvoiceGroup[];
  client_payment_batches: ClientPaymentBatch[];
  client_payments: ClientPayment[];
  cleaner_payments: CleanerPayment[];
  expenses: Expense[];
  employees: Employee[];
};

const METHODS = [
  "Bank Transfer", "E-Transfer", "Cash",
  "Credit Card", "Debit Card", "Other",
];

const CATEGORIES = [
  "Supplies", "Insurance", "Internet", "Transportation",
  "Phone", "Equipment", "Software", "Other",
];

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-[#2E7BBE]";

const labelClass = "mb-2 block text-sm font-semibold text-slate-700";

const cardClass =
  "rounded-[24px] border border-slate-100 bg-white p-6 shadow-sm";

function today() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
}

function money(value: number) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
  }).format(Number(value || 0));
}

function dateLabel(value?: string) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-CA", {
        month: "short", day: "numeric", year: "numeric",
      });
}

function statusStyle(status: string) {
  if (status === "Paid") return "bg-green-50 text-green-700 border-green-200";
  if (status === "Pending") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-red-50 text-red-700 border-red-200";
}

export default function AccountingPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<AccountingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
const [editingPayment, setEditingPayment] =
  useState<EditingPayment | null>(null);

const [editAmount, setEditAmount] = useState("");
const [editDate, setEditDate] = useState("");
const [editMethod, setEditMethod] = useState("Bank Transfer");
const [editReference, setEditReference] = useState("");
const [editNotes, setEditNotes] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [clientAmount, setClientAmount] = useState("");
  const [clientDate, setClientDate] = useState(today());
  const [clientMethod, setClientMethod] = useState("Bank Transfer");
  const [clientReference, setClientReference] = useState("");
  const [clientNotes, setClientNotes] = useState("");
  const [clientProof, setClientProof] = useState<File | null>(null);

  const [employeeId, setEmployeeId] = useState("");
  const [cleanerAmount, setCleanerAmount] = useState("");
  const [cleanerDate, setCleanerDate] = useState(today());
  const [cleanerMethod, setCleanerMethod] = useState("Bank Transfer");
  const [cleanerReference, setCleanerReference] = useState("");
  const [cleanerNotes, setCleanerNotes] = useState("");
  const [cleanerProof, setCleanerProof] = useState<File | null>(null);

  const [category, setCategory] = useState("Supplies");
  const [description, setDescription] = useState("");
  const [vendor, setVendor] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(today());
  const [expenseMethod, setExpenseMethod] = useState("Bank Transfer");
  const [expenseReference, setExpenseReference] = useState("");
  const [expenseNotes, setExpenseNotes] = useState("");
  const [expenseProof, setExpenseProof] = useState<File | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/accounting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "overview" }),
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || result.success === false) {
        throw new Error(result.error || "Unable to load accounting.");
      }

      setData(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load accounting.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const invoices = data?.invoices ?? [];
  const employees = data?.employees ?? [];
  const clientPayments = data?.client_payments ?? [];
  const invoiceGroups = data?.invoice_groups ?? [];
  const clientPaymentBatches = data?.client_payment_batches ?? [];
  const cleanerPayments = data?.cleaner_payments ?? [];
  const expenses = data?.expenses ?? [];
  const overview = data?.overview;

  const groupKey = (group: InvoiceGroup) => `${group.owner_id}|${group.period_start}|${group.period_end}`;
  const groupBalance = (group: InvoiceGroup) => group.invoices.reduce((sum, invoice) => sum + Number(invoice.balance_due || 0), 0);
  const payableGroups = invoiceGroups.filter((group) => groupBalance(group) > 0.005);
  const selectedGroup = payableGroups.find((group) => groupKey(group) === selectedGroupId);

  const paymentHistory = [
    ...clientPayments.map((payment) => ({
  key: `legacy-${payment.id}`,
  id: payment.id,
  kind: "legacy" as const,
  date: payment.payment_date,
  label: invoices.find((invoice) => invoice.id === payment.invoice_id)?.invoice_number || `Invoice #${payment.invoice_id}`,
  method: payment.payment_method,
  reference: payment.reference_number,
  proofName: payment.proof_file_name,
  proofPath: payment.proof_path,
  amount: Number(payment.amount || 0),
  notes: payment.notes || "",
})),
    ...clientPaymentBatches.map((payment) => {
      const group = invoiceGroups.find((item) =>
        item.owner_id === payment.owner_id &&
        item.period_start === payment.period_start &&
        item.period_end === payment.period_end
      );
    return {
  key: `batch-${payment.id}`,
  id: payment.id,
  kind: "batch" as const,
  date: payment.payment_date,
  label: `${group?.owner_name || `Client #${payment.owner_id}`} · ${dateLabel(payment.period_start)} — ${dateLabel(payment.period_end)}`,
  method: payment.payment_method,
  reference: payment.reference_number,
  proofName: payment.proof_file_name,
  proofPath: payment.proof_path,
  amount: Number(payment.amount || 0),
  notes: payment.notes || "",
};
    }),
  ].sort((a, b) => b.date.localeCompare(a.date));

  async function uploadProof(file: File, folder: string) {
    const form = new FormData();
    form.append("file", file);
    form.append("folder", folder);

    const response = await fetch("/api/accounting/upload", {
      method: "POST",
      body: form,
    });

    let result: {
      success?: boolean;
      error?: string;
      data?: {
        path?: string;
        fileName?: string;
        size?: number;
        contentType?: string;
      };
    };

    try {
      result = await response.json();
    } catch {
      throw new Error("The server returned an invalid response while uploading the proof.");
    }

    // The upload API returns path and fileName inside result.data.
    if (!response.ok || result.success !== true || !result.data?.path) {
      throw new Error(result.error || `Could not upload proof (HTTP ${response.status}).`);
    }

    return {
      path: result.data.path,
      fileName: result.data.fileName || file.name,
    };
  }

  async function saveRecord(payload: Record<string, unknown>) {
    const response = await fetch("/api/accounting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const result = await response.json();
        if (!response.ok || result.success === false) {
      throw new Error(result.error || "Could not save record.");
    }

    return result.data;
  }

  function clearMessages() {
    setError("");
    setSuccess("");
  }

  function startEditingPayment(payment: EditingPayment) {
    clearMessages();
    setEditingPayment(payment);
    setEditAmount(payment.amount);
    setEditDate(payment.paymentDate);
    setEditMethod(payment.paymentMethod || "Bank Transfer");
    setEditReference(payment.referenceNumber || "");
    setEditNotes(payment.notes || "");
  }

  function closeEditingPayment() {
    setEditingPayment(null);
    setEditAmount("");
    setEditDate("");
    setEditMethod("Bank Transfer");
    setEditReference("");
    setEditNotes("");
  }

  async function handleUpdatePayment(event: React.FormEvent) {
    event.preventDefault();
    if (!editingPayment) return;

    clearMessages();

    const amount = Number(editAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    if (!editDate) {
      setError("Select a payment date.");
      return;
    }

    const actions = {
      legacy: "update-client-payment",
      batch: "update-client-payment-batch",
      cleaner: "update-cleaner-payment",
    };

    try {
      setSaving(true);

      await saveRecord({
        action: actions[editingPayment.kind],
        paymentId: editingPayment.id,
        amount,
        paymentDate: editDate,
        paymentMethod: editMethod,
        referenceNumber: editReference,
        notes: editNotes,
      });

      closeEditingPayment();
      setSuccess("Payment successfully updated.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update payment."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePayment(
    paymentId: number,
    kind: EditingPayment["kind"],
    label: string
  ) {
    const confirmed = window.confirm(
      `Are you sure you want to delete this payment?\n\n${label}\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    clearMessages();

    const actions = {
      legacy: "delete-client-payment",
      batch: "delete-client-payment-batch",
      cleaner: "delete-cleaner-payment",
    };

    try {
      setSaving(true);

      await saveRecord({
        action: actions[kind],
        paymentId,
      });

      setSuccess("Payment successfully deleted.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete payment."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleClientPayment(event: React.FormEvent) {
    event.preventDefault();
    clearMessages();

    if (!selectedGroup || !clientProof) {
      setError("Select a customer billing period and attach its payment proof.");
      return;
    }

    const amount = Number(clientAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    if (amount > groupBalance(selectedGroup) + 0.005) {
      setError(`The maximum remaining balance is ${money(groupBalance(selectedGroup))}.`);
      return;
    }

    try {
      setSaving(true);
      const proof = await uploadProof(clientProof, "client-payments");

      await saveRecord({
        action: "create-client-payment-batch",
        ownerId: selectedGroup.owner_id,
        periodStart: selectedGroup.period_start,
        periodEnd: selectedGroup.period_end,
        amount,
        paymentDate: clientDate,
        paymentMethod: clientMethod,
        referenceNumber: clientReference,
        notes: clientNotes,
        proofPath: proof.path,
        proofFileName: proof.fileName,
      });

      setSelectedGroupId("");
      setClientAmount("");
      setClientDate(today());
      setClientMethod("Bank Transfer");
      setClientReference("");
      setClientNotes("");
      setClientProof(null);

      const file = document.getElementById("client-proof") as HTMLInputElement | null;
      if (file) file.value = "";

      setSuccess("Client payment successfully recorded.");
      setTab("client");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save payment.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCleanerPayment(event: React.FormEvent) {
    event.preventDefault();
    clearMessages();

    if (!employeeId || !cleanerProof) {
      setError("Select a cleaner and attach the payment proof.");
      return;
    }

    const amount = Number(cleanerAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    try {
      setSaving(true);
      const proof = await uploadProof(cleanerProof, "cleaner-payments");

      await saveRecord({
        action: "create-cleaner-payment",
        employeeId: Number(employeeId),
        amount,
        paymentDate: cleanerDate,
        paymentMethod: cleanerMethod,
        referenceNumber: cleanerReference,
        notes: cleanerNotes,
        proofPath: proof.path,
        proofFileName: proof.fileName,
      });

      setEmployeeId("");
      setCleanerAmount("");
      setCleanerDate(today());
      setCleanerMethod("Bank Transfer");
      setCleanerReference("");
      setCleanerNotes("");
      setCleanerProof(null);

      const file = document.getElementById("cleaner-proof") as HTMLInputElement | null;
      if (file) file.value = "";

      setSuccess("Cleaner payment successfully recorded.");
      setTab("cleaners");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save payment.");
    } finally {
      setSaving(false);
    }
  }

  async function handleExpense(event: React.FormEvent) {
    event.preventDefault();
    clearMessages();

    if (!expenseProof) {
      setError("Attach the expense receipt or proof.");
      return;
    }

    const amount = Number(expenseAmount);

    if (!Number.isFinite(amount) || amount <= 0 || !description.trim()) {
      setError("Enter a valid description and amount.");
      return;
    }

    try {
      setSaving(true);
      const proof = await uploadProof(expenseProof, "company-expenses");

      await saveRecord({
        action: "create-expense",
        category,
        description,
        vendor,
        amount,
        expenseDate,
        paymentMethod: expenseMethod,
        referenceNumber: expenseReference,
        notes: expenseNotes,
        proofPath: proof.path,
        proofFileName: proof.fileName,
      });

      setCategory("Supplies");
      setDescription("");
      setVendor("");
      setExpenseAmount("");
      setExpenseDate(today());
      setExpenseMethod("Bank Transfer");
      setExpenseReference("");
      setExpenseNotes("");
      setExpenseProof(null);

      const file = document.getElementById("expense-proof") as HTMLInputElement | null;
      if (file) file.value = "";

      setSuccess("Company expense successfully recorded.");
      setTab("expenses");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save expense.");
    } finally {
      setSaving(false);
    }
  }

  const filteredInvoices = invoices.filter((invoice) => {
    const term = search.toLowerCase().trim();
    return !term || [
      invoice.invoice_number,
      invoice.property_name,
      invoice.property_address,
    ].some((value) => value?.toLowerCase().includes(term));
  });

  function TabButton({
    value,
    label,
    icon,
  }: {
    value: Tab;
    label: string;
    icon: React.ReactNode;
  }) {
    return (
      <button
        type="button"
        onClick={() => {
          clearMessages();
          setTab(value);
          setSearch("");
        }}
        className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold ${
          tab === value
            ? "bg-[#1F4E79] text-white"
            : "text-slate-500 hover:bg-slate-100"
        }`}
      >
        {icon}
        {label}
      </button>
    );
  }

  function StatCard({
    title,
    value,
    description,
    icon,
  }: {
    title: string;
    value: string;
    description: string;
    icon: React.ReactNode;
  }) {
    return (
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-500">{title}</p>
            <p className="mt-3 text-2xl font-black text-[#1F4E79]">{value}</p>
            <p className="mt-2 text-xs text-slate-400">{description}</p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#2E7BBE]">
            {icon}
          </div>
        </div>
      </div>
    );
  }

  async function openProof(path?: string) {
    if (!path) {
      setError("Proof file path is missing.");
      return;
    }

    const newWindow = window.open("about:blank", "_blank");

    if (!newWindow) {
      setError("Please allow pop-ups to open the proof.");
      return;
    }

    try {
      const response = await fetch(
        `/api/accounting/proof?path=${encodeURIComponent(path)}`
      );
      const result = await response.json();

      if (!response.ok || !result.success || !result.data?.url) {
        throw new Error(result.error || "Could not open proof.");
      }

      newWindow.location.href = result.data.url;
    } catch (err) {
      newWindow.close();
      setError(
        err instanceof Error ? err.message : "Could not open proof."
      );
    }
  }

  function ProofName({
    name,
    path,
  }: {
    name?: string;
    path?: string;
  }) {
    return (
      <button
        type="button"
        onClick={() => void openProof(path)}
        disabled={!path}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#2E7BBE] hover:underline disabled:cursor-not-allowed disabled:text-slate-400"
      >
        <FileText className="h-4 w-4" />
        {name || "Proof uploaded"}
      </button>
    );
  }

  {editingPayment && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-black text-[#1F4E79]">
              Edit Payment
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {editingPayment.label}
            </p>
          </div>

          <button
            type="button"
            onClick={closeEditingPayment}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleUpdatePayment} className="space-y-5">
          <div>
            <label className={labelClass}>Amount (CAD) *</label>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={editAmount}
              onChange={(event) => setEditAmount(event.target.value)}
              className={inputClass}
            />
            {editingPayment.kind !== "cleaner" && (
              <p className="mt-1 text-xs text-slate-500">
                The amount must respect the remaining balance of the original invoice or billing period.
              </p>
            )}
          </div>

          <div>
            <label className={labelClass}>Payment date *</label>
            <input
              required
              type="date"
              value={editDate}
              onChange={(event) => setEditDate(event.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Payment method *</label>
            <select
              value={editMethod}
              onChange={(event) => setEditMethod(event.target.value)}
              className={inputClass}
            >
              {METHODS.map((method) => (
                <option key={method} value={method}>{method}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Reference number</label>
            <input
              value={editReference}
              onChange={(event) => setEditReference(event.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              value={editNotes}
              onChange={(event) => setEditNotes(event.target.value)}
              rows={3}
              className={inputClass}
            />
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeEditingPayment}
              disabled={saving}
              className="rounded-xl border border-slate-200 px-5 py-3 font-semibold text-slate-600"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2E7BBE] px-6 py-3 font-bold text-white disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Save className="h-5 w-5" />
              )}
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )}

  if (loading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB]">
        <div className="text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-[#2E7BBE]" />
          <p className="mt-4 text-slate-500">Loading PURESPACE accounting...</p>
        </div>
      </div>
    );
  }

  if (!data && error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB] p-6">
        <div className="rounded-3xl bg-white p-8 text-center shadow-lg">
          <AlertCircle className="mx-auto h-12 w-12 text-red-500" />
          <h1 className="mt-4 text-2xl font-black text-[#1F4E79]">
            Accounting could not load
          </h1>
          <p className="mt-3 text-sm text-slate-500">{error}</p>
          <button
            onClick={() => void loadData()}
            className="mt-6 rounded-xl bg-[#2E7BBE] px-6 py-3 font-semibold text-white"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB]">
      <div className="mx-auto max-w-[1700px] space-y-7 px-5 py-8 sm:px-8">
        <header className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.25em] text-[#2E7BBE]">
              Finance Department
            </p>
            <h1 className="mt-2 text-4xl font-black text-[#1F4E79]">
              Accounting
            </h1>
            <p className="mt-2 text-slate-500">
              Financial records, payments, expenses and invoice balances.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 font-semibold text-[#1F4E79]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh data
          </button>
        </header>

        {error && (
          <div className="flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-3 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-700">
            <CheckCircle2 className="h-5 w-5" />
            {success}
          </div>
        )}

        <nav className="flex gap-2 overflow-x-auto rounded-2xl border border-slate-100 bg-white p-2 shadow-sm">
          <TabButton value="overview" label="Overview" icon={<Wallet className="h-4 w-4" />} />
          <TabButton value="invoices" label="Invoices" icon={<FileText className="h-4 w-4" />} />
          <TabButton value="client" label="Client Payments" icon={<TrendingUp className="h-4 w-4" />} />
          <TabButton value="cleaners" label="Cleaner Payments" icon={<Users className="h-4 w-4" />} />
          <TabButton value="expenses" label="Company Expenses" icon={<Receipt className="h-4 w-4" />} />
        </nav>

        {tab === "overview" && overview && (
          <div className="space-y-7">
            <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              <StatCard title="Total Invoiced" value={money(overview.total_invoiced)} description={`${overview.invoice_count} invoices`} icon={<FileText className="h-6 w-6" />} />
              <StatCard title="Money Received" value={money(overview.total_received)} description={`${overview.client_payment_count} payments`} icon={<TrendingUp className="h-6 w-6" />} />
              <StatCard title="Outstanding Invoices" value={money(overview.outstanding_invoices)} description="Remaining client balances" icon={<Clock className="h-6 w-6" />} />
              <StatCard title="Cleaner Payments" value={money(overview.total_cleaner_payments)} description={`${overview.cleaner_payment_count} payments`} icon={<Users className="h-6 w-6" />} />
              <StatCard title="Company Expenses" value={money(overview.total_expenses)} description={`${overview.expense_count} expenses`} icon={<TrendingDown className="h-6 w-6" />} />
              <StatCard title="Net Balance" value={money(overview.net_balance)} description="Received less payments and expenses" icon={<Wallet className="h-6 w-6" />} />
            </section>

            <section className={cardClass}>
              <h2 className="text-xl font-black text-[#1F4E79]">Recent Financial Activity</h2>
              <div className="mt-5 space-y-3">
                {[
                  ...clientPayments.map((item) => ({
                    id: `client-${item.id}`,
                    date: item.payment_date,
                    title: `Client payment · Invoice #${item.invoice_id}`,
                    amount: item.amount,
                    type: "Received",
                  })),
                  ...clientPaymentBatches.map((item) => {
                    const group = invoiceGroups.find((entry) => entry.owner_id === item.owner_id && entry.period_start === item.period_start && entry.period_end === item.period_end);
                    return {
                      id: `client-batch-${item.id}`,
                      date: item.payment_date,
                      title: `Client payment · ${group?.owner_name || `Client #${item.owner_id}`}`,
                      amount: item.amount,
                      type: "Received",
                    };
                  }),
                  ...cleanerPayments.map((item) => ({
                    id: `cleaner-${item.id}`,
                    date: item.payment_date,
                    title: `Cleaner payment · ${item.employee?.name || "Employee"}`,
                    amount: item.amount,
                    type: "Paid",
                  })),
                  ...expenses.map((item) => ({
                    id: `expense-${item.id}`,
                    date: item.expense_date,
                    title: `${item.category} · ${item.description}`,
                    amount: item.amount,
                    type: "Expense",
                  })),
                ]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .slice(0, 8)
                  .map((item) => (
                    <div key={item.id} className="flex flex-col justify-between gap-2 rounded-xl border border-slate-100 p-4 sm:flex-row sm:items-center">
                      <div>
                        <p className="font-semibold text-slate-700">{item.title}</p>
                        <p className="mt-1 text-xs text-slate-400">{dateLabel(item.date)} · {item.type}</p>
                      </div>
                      <p className={`font-bold ${item.type === "Received" ? "text-green-600" : "text-slate-700"}`}>
                        {item.type === "Received" ? "+" : "-"}{money(item.amount)}
                      </p>
                    </div>
                  ))}
                {clientPayments.length === 0 && clientPaymentBatches.length === 0 && cleanerPayments.length === 0 && expenses.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-400">No financial activity recorded yet.</p>
                )}
              </div>
            </section>
          </div>
        )}

        {tab === "invoices" && (
          <section className={cardClass}>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-xl font-black text-[#1F4E79]">Invoice History</h2>
                <p className="mt-1 text-sm text-slate-500">Existing invoices and recorded payment balances.</p>
              </div>
              <div className="relative sm:max-w-sm">
                <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoice or property..." className={`${inputClass} pl-11`} />
              </div>
            </div>

            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-4">Invoice</th>
                    <th className="px-3 py-4">Property</th>
                    <th className="px-3 py-4 text-right">Total</th>
                    <th className="px-3 py-4 text-right">Received</th>
                    <th className="px-3 py-4 text-right">Balance</th>
                    <th className="px-3 py-4">Status</th>
                    <th className="px-3 py-4">Period</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoices.map((invoice) => (
                    <tr key={invoice.id}>
                      <td className="px-3 py-4 font-semibold text-[#1F4E79]">{invoice.invoice_number || `#${invoice.id}`}</td>
                      <td className="px-3 py-4">
                        <p className="font-semibold text-slate-700">{invoice.property_name || "Property"}</p>
                        <p className="text-xs text-slate-400">{invoice.property_address}</p>
                      </td>
                      <td className="px-3 py-4 text-right">{money(invoice.total_due)}</td>
                      <td className="px-3 py-4 text-right text-green-700">{money(invoice.total_paid)}</td>
                      <td className="px-3 py-4 text-right font-bold">{money(invoice.balance_due)}</td>
                      <td className="px-3 py-4">
                        <span className={`rounded-full border px-3 py-1 text-xs font-bold ${statusStyle(invoice.calculated_payment_status)}`}>
                          {invoice.calculated_payment_status}
                        </span>
                      </td>
                      <td className="px-3 py-4 text-xs text-slate-500">{dateLabel(invoice.period_start)} — {dateLabel(invoice.period_end)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredInvoices.length === 0 && <p className="py-10 text-center text-sm text-slate-400">No invoices found.</p>}
            </div>
          </section>
        )}

        {tab === "client" && (
          <div className="space-y-6">
            <section className={cardClass}>
              <h2 className="text-xl font-black text-[#1F4E79]">Record Client Payment</h2>
              <p className="mt-1 text-sm text-slate-500">Register one full or partial payment for an existing customer billing period. Original invoices remain unchanged.</p>
              <form onSubmit={handleClientPayment} className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                <div className="md:col-span-2 xl:col-span-3">
                  <label className={labelClass}>Customer and billing period *</label>
                  <select required value={selectedGroupId} onChange={(event) => { setSelectedGroupId(event.target.value); setClientAmount(""); }} className={inputClass}>
                    <option value="">Select customer and period</option>
                    {payableGroups.map((group) => (
                      <option key={groupKey(group)} value={groupKey(group)}>
                        {group.owner_name} · {dateLabel(group.period_start)} — {dateLabel(group.period_end)} · Balance: {money(groupBalance(group))}
                      </option>
                    ))}
                  </select>
                  {selectedGroup && (
                    <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-[#1F4E79]">{selectedGroup.owner_name}</p>
                        <p className="text-sm font-bold text-[#2E7BBE]">Remaining: {money(groupBalance(selectedGroup))}</p>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{dateLabel(selectedGroup.period_start)} — {dateLabel(selectedGroup.period_end)}</p>
                      <div className="mt-3 space-y-2">
                        {selectedGroup.invoices.map((invoice) => (
                          <div key={invoice.id} className="flex flex-wrap justify-between gap-2 border-t border-blue-100 pt-2 text-sm">
                            <span className="text-slate-700">{invoice.invoice_number || `Invoice #${invoice.id}`} · {invoice.property_name || "Property"}</span>
                            <span className="font-semibold text-slate-700">{money(invoice.balance_due)} remaining</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {payableGroups.length === 0 && <p className="mt-2 text-sm text-slate-400">There are no outstanding customer invoice groups.</p>}
                </div>
                <div>
                  <label className={labelClass}>Amount (CAD) *</label>
                  <input required type="number" min="0.01" step="0.01" max={selectedGroup ? groupBalance(selectedGroup) : undefined} value={clientAmount} onChange={(event) => setClientAmount(event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Payment date *</label>
                  <input required type="date" value={clientDate} onChange={(event) => setClientDate(event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Payment method *</label>
                  <select value={clientMethod} onChange={(event) => setClientMethod(event.target.value)} className={inputClass}>
                    {METHODS.map((method) => <option key={method}>{method}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Reference number</label>
                  <input value={clientReference} onChange={(event) => setClientReference(event.target.value)} className={inputClass} />
                </div>
                <div className="md:col-span-2">
                  <label className={labelClass}>Notes</label>
                  <input value={clientNotes} onChange={(event) => setClientNotes(event.target.value)} className={inputClass} />
                </div>
                <div className="md:col-span-2 xl:col-span-3">
                  <label className={labelClass}>Payment proof * (PDF, JPG, PNG, WEBP · Max 10 MB)</label>
                  <input id="client-proof" required type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => setClientProof(event.target.files?.[0] || null)} className={inputClass} />
                </div>
                <div className="md:col-span-2 xl:col-span-3">
                  <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#2E7BBE] px-7 py-3 font-bold text-white disabled:opacity-50">
                    {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
                    {saving ? "Saving..." : "Save Client Payment"}
                  </button>
                </div>
              </form>
            </section>

            <section className={cardClass}>
              <h2 className="text-xl font-black text-[#1F4E79]">Client Payment History</h2>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-400">
                   <tr>
  <th className="px-3 py-4">Date</th>
  <th className="px-3 py-4">Invoice</th>
  <th className="px-3 py-4">Method</th>
  <th className="px-3 py-4">Reference</th>
  <th className="px-3 py-4">Proof</th>
  <th className="px-3 py-4 text-right">Amount</th>
  <th className="px-3 py-4 text-center">Actions</th>
</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paymentHistory.map((payment) => (
                      <tr key={payment.key}>
                        <td className="px-3 py-4">{dateLabel(payment.date)}</td>
                        <td className="px-3 py-4 font-semibold">{payment.label}</td>
                        <td className="px-3 py-4">{payment.method}</td>
                        <td className="px-3 py-4">{payment.reference || "—"}</td>
                        <td className="px-3 py-4"><ProofName name={payment.proofName} path={payment.proofPath} /></td>
                        <td className="px-3 py-4 text-right font-bold text-green-700">{money(payment.amount)}</td>
                        <td className="px-3 py-4">
  <div className="flex justify-center gap-2">
    <button
      type="button"
      onClick={() =>
        startEditingPayment({
          id: payment.id,
          kind: payment.kind,
          label: payment.label,
          amount: String(payment.amount),
          paymentDate: payment.date,
          paymentMethod: payment.method,
          referenceNumber: payment.reference || "",
          notes: payment.notes,
        })
      }
      className="rounded-lg bg-blue-50 p-2 text-blue-700 hover:bg-blue-100"
      title="Edit payment"
    >
      <Pencil className="h-4 w-4" />
    </button>

    <button
      type="button"
      disabled={saving}
      onClick={() =>
        void handleDeletePayment(
          payment.id,
          payment.kind,
          payment.label
        )
      }
      className="rounded-lg bg-red-50 p-2 text-red-600 hover:bg-red-100 disabled:opacity-50"
      title="Delete payment"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  </div>
</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {paymentHistory.length === 0 && <p className="py-10 text-center text-sm text-slate-400">No client payments recorded yet.</p>}
              </div>
            </section>
          </div>
        )}

        {tab === "cleaners" && (
          <div className="space-y-6">
            <section className={cardClass}>
              <h2 className="text-xl font-black text-[#1F4E79]">Record Cleaner Payment</h2>
              <form onSubmit={handleCleanerPayment} className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                <div>
                  <label className={labelClass}>Cleaner *</label>
                  <select required value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} className={inputClass}>
                    <option value="">Select cleaner</option>
                    {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Amount (CAD) *</label>
                  <input required type="number" min="0.01" step="0.01" value={cleanerAmount} onChange={(event) => setCleanerAmount(event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Payment date *</label>
                  <input required type="date" value={cleanerDate} onChange={(event) => setCleanerDate(event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Payment method *</label>
                  <select value={cleanerMethod} onChange={(event) => setCleanerMethod(event.target.value)} className={inputClass}>
                    {METHODS.map((method) => <option key={method}>{method}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Reference number</label>
                  <input value={cleanerReference} onChange={(event) => setCleanerReference(event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Notes</label>
                  <input value={cleanerNotes} onChange={(event) => setCleanerNotes(event.target.value)} className={inputClass} />
                </div>
                <div className="md:col-span-2 xl:col-span-3">
                  <label className={labelClass}>Payment proof *</label>
                  <input id="cleaner-proof" required type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => setCleanerProof(event.target.files?.[0] || null)} className={inputClass} />
                </div>
                <div className="md:col-span-2 xl:col-span-3">
                  <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#2E7BBE] px-7 py-3 font-bold text-white disabled:opacity-50">
                    {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
                    {saving ? "Saving..." : "Save Cleaner Payment"}
                  </button>
                </div>
              </form>
            </section>

            <section className={cardClass}>
              <h2 className="text-xl font-black text-[#1F4E79]">Cleaner Payment History</h2>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-400">
                   <tr>
  <th className="px-3 py-4">Date</th>
  <th className="px-3 py-4">Cleaner</th>
  <th className="px-3 py-4">Method</th>
  <th className="px-3 py-4">Reference</th>
  <th className="px-3 py-4">Proof</th>
  <th className="px-3 py-4 text-right">Amount</th>
  <th className="px-3 py-4 text-center">Actions</th>
</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cleanerPayments.map((payment) => (
                      <tr key={payment.id}>
                        <td className="px-3 py-4">{dateLabel(payment.payment_date)}</td>
                        <td className="px-3 py-4 font-semibold">{payment.employee?.name || `Employee #${payment.employee_id}`}</td>
                        <td className="px-3 py-4">{payment.payment_method}</td>
                        <td className="px-3 py-4">{payment.reference_number || "—"}</td>
                        <td className="px-3 py-4"><ProofName name={payment.proof_file_name} path={payment.proof_path} /></td>
                        <td className="px-3 py-4 text-right font-bold">{money(payment.amount)}</td>
                        <td className="px-3 py-4">
  <div className="flex justify-center gap-2">
    <button
      type="button"
      onClick={() =>
        startEditingPayment({
          id: payment.id,
          kind: "cleaner",
          label: payment.employee?.name || `Employee #${payment.employee_id}`,
          amount: String(payment.amount),
          paymentDate: payment.payment_date,
          paymentMethod: payment.payment_method,
          referenceNumber: payment.reference_number || "",
          notes: payment.notes || "",
        })
      }
      className="rounded-lg bg-blue-50 p-2 text-blue-700 hover:bg-blue-100"
      title="Edit payment"
    >
      <Pencil className="h-4 w-4" />
    </button>

    <button
      type="button"
      disabled={saving}
      onClick={() =>
        void handleDeletePayment(
          payment.id,
          "cleaner",
          payment.employee?.name || `Employee #${payment.employee_id}`
        )
      }
      className="rounded-lg bg-red-50 p-2 text-red-600 hover:bg-red-100 disabled:opacity-50"
      title="Delete payment"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  </div>
</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {cleanerPayments.length === 0 && <p className="py-10 text-center text-sm text-slate-400">No cleaner payments recorded yet.</p>}
              </div>
            </section>
          </div>
        )}

        {tab === "expenses" && (
          <div className="space-y-6">
            <section className={cardClass}>
              <h2 className="text-xl font-black text-[#1F4E79]">Record Company Expense</h2>
              <form onSubmit={handleExpense} className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                <div>
                  <label className={labelClass}>Category *</label>
                  <select value={category} onChange={(event) => setCategory(event.target.value)} className={inputClass}>
                    {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Description *</label>
                  <input required value={description} onChange={(event) => setDescription(event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Vendor / Store</label>
                  <input value={vendor} onChange={(event) => setVendor(event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Amount (CAD) *</label>
                  <input required type="number" min="0.01" step="0.01" value={expenseAmount} onChange={(event) => setExpenseAmount(event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Expense date *</label>
                  <input required type="date" value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Payment method</label>
                  <select value={expenseMethod} onChange={(event) => setExpenseMethod(event.target.value)} className={inputClass}>
                    {METHODS.map((method) => <option key={method}>{method}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Reference number</label>
                  <input value={expenseReference} onChange={(event) => setExpenseReference(event.target.value)} className={inputClass} />
                </div>
                <div className="md:col-span-2">
                  <label className={labelClass}>Notes</label>
                  <input value={expenseNotes} onChange={(event) => setExpenseNotes(event.target.value)} className={inputClass} />
                </div>
                <div className="md:col-span-2 xl:col-span-3">
                  <label className={labelClass}>Receipt / proof *</label>
                  <input id="expense-proof" required type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => setExpenseProof(event.target.files?.[0] || null)} className={inputClass} />
                </div>
                <div className="md:col-span-2 xl:col-span-3">
                  <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#2E7BBE] px-7 py-3 font-bold text-white disabled:opacity-50">
                    {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
                    {saving ? "Saving..." : "Save Company Expense"}
                  </button>
                </div>
              </form>
            </section>

            <section className={cardClass}>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <h2 className="text-xl font-black text-[#1F4E79]">Company Expense History</h2>
                <p className="text-lg font-black text-[#1F4E79]">
                  {money(expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0))}
                </p>
              </div>
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[750px] text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <tr><th className="px-3 py-4">Date</th><th className="px-3 py-4">Category</th><th className="px-3 py-4">Description</th><th className="px-3 py-4">Vendor</th><th className="px-3 py-4">Proof</th><th className="px-3 py-4 text-right">Amount</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expenses.map((expense) => (
                      <tr key={expense.id}>
                        <td className="px-3 py-4">{dateLabel(expense.expense_date)}</td>
                        <td className="px-3 py-4">{expense.category}</td>
                        <td className="px-3 py-4 font-semibold">{expense.description}</td>
                        <td className="px-3 py-4">{expense.vendor || "—"}</td>
                        <td className="px-3 py-4"><ProofName name={expense.proof_file_name} path={expense.proof_path} /></td>
                        <td className="px-3 py-4 text-right font-bold">{money(expense.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {expenses.length === 0 && <p className="py-10 text-center text-sm text-slate-400">No company expenses recorded yet.</p>}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
