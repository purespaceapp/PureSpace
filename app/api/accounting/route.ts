
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireOfficeSession } from "@/lib/auth/authorization";

const EXPENSE_CATEGORIES = [
  "Supplies",
  "Insurance",
  "Internet",
  "Transportation",
  "Phone",
  "Equipment",
  "Software",
  "Other",
];

const PAYMENT_METHODS = [
  "Bank Transfer",
  "E-Transfer",
  "Cash",
  "Credit Card",
  "Debit Card",
  "Other",
];

function jsonError(message: string, status = 400) {
  return NextResponse.json(
    { success: false, error: message },
    { status }
  );
}

function validId(value: unknown): number | null {
  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validAmount(value: unknown): number | null {
  const amount = Number(value);

  return Number.isFinite(amount) && amount > 0
    ? Math.round(amount * 100) / 100
    : null;
}

function validDate(value: unknown): string | null {
  if (typeof value !== "string") return null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return value;
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const result = value.trim();

  return result.length > 0 ? result : null;
}

function validPaymentMethod(value: unknown): string | null {
  const method = cleanText(value) || "Bank Transfer";

  return PAYMENT_METHODS.includes(method) ? method : null;
}

async function getOfficeSession() {
  return await requireOfficeSession();
}

export async function POST(request: Request) {
  try {
    const session = await getOfficeSession();

    if (!session) {
      return jsonError("Unauthorized", 401);
    }

    const body = await request.json();
    const action = body?.action;

    // =====================================================
    // ACCOUNTING OVERVIEW AND COMPLETE DATA
    // =====================================================

    if (action === "list" || action === "overview") {
      const [
        invoicesResult,
        clientPaymentsResult,
        cleanerPaymentsResult,
        expensesResult,
        employeesResult,
      ] = await Promise.all([
        supabaseAdmin
          .from("invoices")
          .select("*")
          .order("period_end", { ascending: false }),

        supabaseAdmin
          .from("client_payments")
          .select("*")
          .order("payment_date", { ascending: false }),

        supabaseAdmin
          .from("cleaner_payments")
          .select("*")
          .order("payment_date", { ascending: false }),

        supabaseAdmin
          .from("company_expenses")
          .select("*")
          .order("expense_date", { ascending: false }),

        supabaseAdmin
          .from("employees")
          .select("id, name, status")
          .order("name"),
      ]);

      const errors = [
        invoicesResult.error,
        clientPaymentsResult.error,
        cleanerPaymentsResult.error,
        expensesResult.error,
        employeesResult.error,
      ].filter(Boolean);

      if (errors.length > 0) {
        console.error("Accounting list error:", errors);

        return jsonError(
          "Unable to load accounting information.",
          500
        );
      }

      const invoices = invoicesResult.data ?? [];
      const clientPayments = clientPaymentsResult.data ?? [];
      const cleanerPayments = cleanerPaymentsResult.data ?? [];
      const expenses = expensesResult.data ?? [];
      const employees = employeesResult.data ?? [];

      const employeeMap = new Map(
        employees.map((employee) => [
          Number(employee.id),
          employee,
        ])
      );

      const cleanerPaymentsWithEmployee = cleanerPayments.map(
        (payment) => ({
          ...payment,
          employee: employeeMap.get(Number(payment.employee_id)) ?? null,
        })
      );

      const clientPaymentsByInvoice = new Map<number, number>();

      for (const payment of clientPayments) {
        const invoiceId = Number(payment.invoice_id);

        clientPaymentsByInvoice.set(
          invoiceId,
          (clientPaymentsByInvoice.get(invoiceId) ?? 0) +
            Number(payment.amount || 0)
        );
      }

      const invoicesWithPayments = invoices.map((invoice) => {
        const totalDue = Number(invoice.total_due || 0);

        const totalPaid =
          clientPaymentsByInvoice.get(Number(invoice.id)) ?? 0;

        const balance = Math.max(0, totalDue - totalPaid);

        return {
          ...invoice,
          total_paid: totalPaid,
          balance_due: balance,
          calculated_payment_status:
            balance <= 0.005
              ? "Paid"
              : totalPaid > 0
                ? "Pending"
                : "Unpaid",
        };
      });

      const totalInvoiced = invoices.reduce(
        (sum, invoice) => sum + Number(invoice.total_due || 0),
        0
      );

      const totalReceived = clientPayments.reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      );

      const totalCleanerPayments = cleanerPayments.reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      );

      const totalExpenses = expenses.reduce(
        (sum, expense) => sum + Number(expense.amount || 0),
        0
      );

      return NextResponse.json({
        success: true,
        data: {
          overview: {
            total_invoiced: totalInvoiced,
            total_received: totalReceived,
            total_cleaner_payments: totalCleanerPayments,
            total_expenses: totalExpenses,
            outstanding_invoices: Math.max(
              0,
              totalInvoiced - totalReceived
            ),
            net_balance:
              totalReceived -
              totalCleanerPayments -
              totalExpenses,
            invoice_count: invoices.length,
            client_payment_count: clientPayments.length,
            cleaner_payment_count: cleanerPayments.length,
            expense_count: expenses.length,
          },

          invoices: invoicesWithPayments,
          client_payments: clientPayments,
          cleaner_payments: cleanerPaymentsWithEmployee,
          expenses,
          employees,
        },
      });
    }

    // =====================================================
    // CREATE CLIENT PAYMENT
    // =====================================================

    if (action === "create-client-payment") {
      const invoiceId = validId(body.invoiceId);
      const amount = validAmount(body.amount);
      const paymentDate = validDate(body.paymentDate);
      const paymentMethod = validPaymentMethod(body.paymentMethod);
      const proofPath = cleanText(body.proofPath);

      if (
        !invoiceId ||
        !amount ||
        !paymentDate ||
        !paymentMethod ||
        !proofPath
      ) {
        return jsonError(
          "Invoice, amount, date, payment method and proof are required."
        );
      }

      const { data: invoice, error: invoiceError } =
        await supabaseAdmin
          .from("invoices")
          .select("id, invoice_number, total_due, payment_status")
          .eq("id", invoiceId)
          .maybeSingle();

      if (invoiceError) throw invoiceError;

      if (!invoice) {
        return jsonError("Invoice not found.", 404);
      }

      const { data: existingPayments, error: paymentsError } =
        await supabaseAdmin
          .from("client_payments")
          .select("amount")
          .eq("invoice_id", invoiceId);

      if (paymentsError) throw paymentsError;

      const alreadyPaid = (existingPayments ?? []).reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      );

      const totalDue = Number(invoice.total_due || 0);
      const remaining = Math.max(0, totalDue - alreadyPaid);

      if (amount > remaining + 0.005) {
        return jsonError(
          `Payment exceeds the remaining invoice balance of $${remaining.toFixed(2)}.`
        );
      }

      const { data: payment, error: createError } =
        await supabaseAdmin
          .from("client_payments")
          .insert({
            invoice_id: invoiceId,
            amount,
            payment_date: paymentDate,
            payment_method: paymentMethod,
            reference_number: cleanText(body.referenceNumber),
            proof_path: proofPath,
            proof_file_name: cleanText(body.proofFileName),
            notes: cleanText(body.notes),
          })
          .select()
          .single();

      if (createError) throw createError;

      const newTotalPaid = alreadyPaid + amount;

      const newStatus =
        newTotalPaid >= totalDue - 0.005
          ? "Paid"
          : "Pending";

      const { error: updateError } = await supabaseAdmin
        .from("invoices")
        .update({ payment_status: newStatus })
        .eq("id", invoiceId);

      if (updateError) {
        await supabaseAdmin
          .from("client_payments")
          .delete()
          .eq("id", payment.id);

        throw updateError;
      }

      return NextResponse.json({
        success: true,
        data: {
          payment,
          invoice_id: invoiceId,
          total_paid: newTotalPaid,
          balance_due: Math.max(0, totalDue - newTotalPaid),
          payment_status: newStatus,
        },
      });
    }

    // =====================================================
    // CREATE CLEANER PAYMENT
    // =====================================================

    if (action === "create-cleaner-payment") {
      const employeeId = validId(body.employeeId);
      const scheduleId =
        body.scheduleId === null ||
        body.scheduleId === undefined ||
        body.scheduleId === ""
          ? null
          : validId(body.scheduleId);

      const amount = validAmount(body.amount);
      const paymentDate = validDate(body.paymentDate);
      const paymentMethod = validPaymentMethod(body.paymentMethod);
      const proofPath = cleanText(body.proofPath);

      if (
        !employeeId ||
        !amount ||
        !paymentDate ||
        !paymentMethod ||
        !proofPath ||
        (body.scheduleId && !scheduleId)
      ) {
        return jsonError(
          "Cleaner, amount, date, payment method and proof are required."
        );
      }

      const { data: employee, error: employeeError } =
        await supabaseAdmin
          .from("employees")
          .select("id, name, status")
          .eq("id", employeeId)
          .maybeSingle();

      if (employeeError) throw employeeError;

      if (!employee) {
        return jsonError("Employee not found.", 404);
      }

      if (scheduleId) {
        const { data: schedule, error: scheduleError } =
          await supabaseAdmin
            .from("schedule")
            .select("id")
            .eq("id", scheduleId)
            .maybeSingle();

        if (scheduleError) throw scheduleError;

        if (!schedule) {
          return jsonError("Schedule not found.", 404);
        }
      }

      const { data, error } = await supabaseAdmin
        .from("cleaner_payments")
        .insert({
          employee_id: employeeId,
          schedule_id: scheduleId,
          amount,
          payment_date: paymentDate,
          payment_method: paymentMethod,
          reference_number: cleanText(body.referenceNumber),
          proof_path: proofPath,
          proof_file_name: cleanText(body.proofFileName),
          notes: cleanText(body.notes),
        })
        .select()
        .single();

      if (error) throw error;

      return NextResponse.json({
        success: true,
        data: {
          ...data,
          employee,
        },
      });
    }

    // =====================================================
    // CREATE COMPANY EXPENSE
    // =====================================================

    if (action === "create-expense") {
      const category = cleanText(body.category);
      const description = cleanText(body.description);
      const vendor = cleanText(body.vendor);
      const amount = validAmount(body.amount);
      const expenseDate = validDate(body.expenseDate);
      const paymentMethod = body.paymentMethod
        ? validPaymentMethod(body.paymentMethod)
        : null;
      const proofPath = cleanText(body.proofPath);

      if (
        !category ||
        !EXPENSE_CATEGORIES.includes(category) ||
        !description ||
        !amount ||
        !expenseDate ||
        !proofPath ||
        (body.paymentMethod && !paymentMethod)
      ) {
        return jsonError(
          "Valid category, description, amount, date and receipt proof are required."
        );
      }

      const { data, error } = await supabaseAdmin
        .from("company_expenses")
        .insert({
          category,
          description,
          vendor,
          amount,
          expense_date: expenseDate,
          payment_method: paymentMethod,
          reference_number: cleanText(body.referenceNumber),
          proof_path: proofPath,
          proof_file_name: cleanText(body.proofFileName),
          notes: cleanText(body.notes),
        })
        .select()
        .single();

      if (error) throw error;

      return NextResponse.json({
        success: true,
        data,
      });
    }

    // =====================================================
    // INVALID ACTION
    // =====================================================

    return jsonError("Invalid accounting action.", 400);
  } catch (error) {
    console.error("Accounting API error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Accounting request failed.",
      },
      { status: 500 }
    );
  }
}
