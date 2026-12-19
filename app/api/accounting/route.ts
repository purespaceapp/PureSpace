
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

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

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getPaymentStatus(totalPaid: number, balance: number) {
  if (balance <= 0.005) return "Paid";
  return totalPaid > 0 ? "Pending" : "Unpaid";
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
    // ACCOUNTING OVERVIEW
    // =====================================================

    if (action === "list" || action === "overview") {
      const [
        invoicesResult,
        clientPaymentsResult,
        paymentBatchesResult,
        paymentAllocationsResult,
        cleanerPaymentsResult,
        expensesResult,
        employeesResult,
      ] = await Promise.all([
        supabaseAdmin
          .from("invoices")
          .select(`
            *,
            properties:property_id(id, name, address),
            owners:owner_id(id, name, email)
          `)
          .order("period_end", { ascending: false }),

        supabaseAdmin
          .from("client_payments")
          .select("*")
          .order("payment_date", { ascending: false }),

        supabaseAdmin
          .from("client_payment_batches")
          .select("*")
          .order("payment_date", { ascending: false }),

        supabaseAdmin
          .from("client_payment_allocations")
          .select("*"),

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
        paymentBatchesResult.error,
        paymentAllocationsResult.error,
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
      const paymentBatches = paymentBatchesResult.data ?? [];
      const paymentAllocations = paymentAllocationsResult.data ?? [];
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
          employee:
            employeeMap.get(Number(payment.employee_id)) ?? null,
        })
      );

      // Existing individual payments.
      const paidByInvoice = new Map<number, number>();

      for (const payment of clientPayments) {
        const invoiceId = Number(payment.invoice_id);

        paidByInvoice.set(
          invoiceId,
          roundMoney(
            (paidByInvoice.get(invoiceId) ?? 0) +
              Number(payment.amount || 0)
          )
        );
      }

      // New consolidated payment allocations.
      for (const allocation of paymentAllocations) {
        const invoiceId = Number(allocation.invoice_id);

        paidByInvoice.set(
          invoiceId,
          roundMoney(
            (paidByInvoice.get(invoiceId) ?? 0) +
              Number(allocation.amount || 0)
          )
        );
      }

      // Calculate each original invoice balance without updating invoices.
      const invoicesWithPayments = invoices.map((invoice) => {
        const totalDue = Number(invoice.total_due || 0);
        const totalPaid =
          paidByInvoice.get(Number(invoice.id)) ?? 0;
        const balance = Math.max(
          0,
          roundMoney(totalDue - totalPaid)
        );

        return {
          ...invoice,
          total_paid: totalPaid,
          balance_due: balance,
          calculated_payment_status: getPaymentStatus(
            totalPaid,
            balance
          ),
        };
      });

      // Group original invoices by customer and billing period.
      const groups = new Map<string, any>();

      for (const invoice of invoicesWithPayments) {
        if (
          invoice.owner_id === null ||
          invoice.owner_id === undefined ||
          !invoice.period_start ||
          !invoice.period_end
        ) {
          continue;
        }

        const key = [
          invoice.owner_id,
          invoice.period_start,
          invoice.period_end,
        ].join("|");

        if (!groups.has(key)) {
          const owner = invoice.owners;

          groups.set(key, {
            id: key,
            owner_id: Number(invoice.owner_id),
            owner_name:
              owner?.name || `Owner #${invoice.owner_id}`,
            owner_email: owner?.email || null,
            period_start: invoice.period_start,
            period_end: invoice.period_end,
            invoices: [],
            total_due: 0,
            total_paid: 0,
            balance_due: 0,
          });
        }

        const group = groups.get(key);

        group.invoices.push(invoice);
        group.total_due = roundMoney(
          group.total_due + Number(invoice.total_due || 0)
        );
        group.total_paid = roundMoney(
          group.total_paid + Number(invoice.total_paid || 0)
        );
        group.balance_due = roundMoney(
          group.balance_due + Number(invoice.balance_due || 0)
        );
      }

      const invoiceGroups = Array.from(groups.values()).map(
        (group) => ({
          ...group,
          payment_status: getPaymentStatus(
            group.total_paid,
            group.balance_due
          ),
        })
      );

      const totalInvoiced = invoices.reduce(
        (sum, invoice) =>
          sum + Number(invoice.total_due || 0),
        0
      );

      // Count each consolidated payment once, not once per allocation.
      const totalReceivedFromOldPayments = clientPayments.reduce(
        (sum, payment) =>
          sum + Number(payment.amount || 0),
        0
      );

      const totalReceivedFromBatches = paymentBatches.reduce(
        (sum, payment) =>
          sum + Number(payment.amount || 0),
        0
      );

      const totalReceived = roundMoney(
        totalReceivedFromOldPayments +
          totalReceivedFromBatches
      );

      const totalCleanerPayments = cleanerPayments.reduce(
        (sum, payment) =>
          sum + Number(payment.amount || 0),
        0
      );

      const totalExpenses = expenses.reduce(
        (sum, expense) =>
          sum + Number(expense.amount || 0),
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
              roundMoney(totalInvoiced - totalReceived)
            ),
            net_balance:
              totalReceived -
              totalCleanerPayments -
              totalExpenses,
            invoice_count: invoices.length,
            client_payment_count:
              clientPayments.length + paymentBatches.length,
            cleaner_payment_count: cleanerPayments.length,
            expense_count: expenses.length,
          },
          invoices: invoicesWithPayments,
          invoice_groups: invoiceGroups,
          client_payments: clientPayments,
          client_payment_batches: paymentBatches,
          client_payment_allocations: paymentAllocations,
          cleaner_payments: cleanerPaymentsWithEmployee,
          expenses,
          employees,
        },
      });
    }

    // =====================================================
    // CREATE CONSOLIDATED CLIENT PAYMENT
    // =====================================================

    if (action === "create-client-payment-batch") {
      const ownerId = validId(body.ownerId);
      const periodStart = validDate(body.periodStart);
      const periodEnd = validDate(body.periodEnd);
      const amount = validAmount(body.amount);
      const paymentDate = validDate(body.paymentDate);
      const paymentMethod = validPaymentMethod(body.paymentMethod);
      const proofPath = cleanText(body.proofPath);

      if (
        !ownerId ||
        !periodStart ||
        !periodEnd ||
        periodEnd < periodStart ||
        !amount ||
        !paymentDate ||
        !paymentMethod ||
        !proofPath
      ) {
        return jsonError(
          "Customer, period, amount, date, payment method and proof are required."
        );
      }

      // Find the original invoices belonging to this exact customer-period.
      const { data: groupInvoices, error: groupError } =
        await supabaseAdmin
          .from("invoices")
          .select("id, owner_id, period_start, period_end, total_due")
          .eq("owner_id", ownerId)
          .eq("period_start", periodStart)
          .eq("period_end", periodEnd)
          .order("id", { ascending: true });

      if (groupError) throw groupError;

      if (!groupInvoices || groupInvoices.length === 0) {
        return jsonError("No invoices were found for this customer and period.", 404);
      }

      const invoiceIds = groupInvoices.map((invoice) =>
        Number(invoice.id)
      );

      // Read previous individual payments and previous allocations.
      const [
        oldPaymentsResult,
        oldAllocationsResult,
      ] = await Promise.all([
        supabaseAdmin
          .from("client_payments")
          .select("invoice_id, amount")
          .in("invoice_id", invoiceIds),

        supabaseAdmin
          .from("client_payment_allocations")
          .select("invoice_id, amount")
          .in("invoice_id", invoiceIds),
      ]);

      if (oldPaymentsResult.error) throw oldPaymentsResult.error;
      if (oldAllocationsResult.error) throw oldAllocationsResult.error;

      const alreadyPaidByInvoice = new Map<number, number>();

      for (const payment of oldPaymentsResult.data ?? []) {
        const id = Number(payment.invoice_id);
        alreadyPaidByInvoice.set(
          id,
          roundMoney(
            (alreadyPaidByInvoice.get(id) ?? 0) +
              Number(payment.amount || 0)
          )
        );
      }

      for (const allocation of oldAllocationsResult.data ?? []) {
        const id = Number(allocation.invoice_id);
        alreadyPaidByInvoice.set(
          id,
          roundMoney(
            (alreadyPaidByInvoice.get(id) ?? 0) +
              Number(allocation.amount || 0)
          )
        );
      }

      const invoiceBalances = groupInvoices.map((invoice) => {
        const id = Number(invoice.id);
        const totalDue = Number(invoice.total_due || 0);
        const alreadyPaid = alreadyPaidByInvoice.get(id) ?? 0;

        return {
          invoice_id: id,
          balance: Math.max(
            0,
            roundMoney(totalDue - alreadyPaid)
          ),
        };
      });

      const groupBalance = roundMoney(
        invoiceBalances.reduce(
          (sum, invoice) => sum + invoice.balance,
          0
        )
      );

      if (amount > groupBalance + 0.005) {
        return jsonError(
          `Payment exceeds the remaining customer-period balance of $${groupBalance.toFixed(2)}.`
        );
      }

      // Allocate the received amount across the original invoices in ID order.
      let amountRemaining = amount;
      const allocations: {
        batch_id?: number;
        invoice_id: number;
        amount: number;
      }[] = [];

      for (const invoice of invoiceBalances) {
        if (amountRemaining <= 0.005) break;
        if (invoice.balance <= 0.005) continue;

        const allocationAmount = roundMoney(
          Math.min(amountRemaining, invoice.balance)
        );

        if (allocationAmount <= 0) continue;

        allocations.push({
          invoice_id: invoice.invoice_id,
          amount: allocationAmount,
        });

        amountRemaining = roundMoney(
          amountRemaining - allocationAmount
        );
      }

      if (amountRemaining > 0.005) {
        return jsonError(
          "The payment could not be fully allocated. Please refresh and try again."
        );
      }

      // Create the consolidated payment record.
      const { data: batch, error: batchError } =
        await supabaseAdmin
          .from("client_payment_batches")
          .insert({
            owner_id: ownerId,
            period_start: periodStart,
            period_end: periodEnd,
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

      if (batchError) throw batchError;

      const allocationRows = allocations.map((allocation) => ({
        ...allocation,
        batch_id: batch.id,
      }));

      const { data: savedAllocations, error: allocationError } =
        await supabaseAdmin
          .from("client_payment_allocations")
          .insert(allocationRows)
          .select();

      if (allocationError) {
        // Remove the batch if its allocations could not be saved.
        const { error: cleanupError } = await supabaseAdmin
          .from("client_payment_batches")
          .delete()
          .eq("id", batch.id);

        if (cleanupError) {
          console.error(
            "Could not clean up incomplete payment batch:",
            cleanupError
          );
        }

        throw allocationError;
      }

      return NextResponse.json({
        success: true,
        data: {
          payment: batch,
          allocations: savedAllocations ?? [],
          owner_id: ownerId,
          period_start: periodStart,
          period_end: periodEnd,
          total_paid: amount,
          balance_due: roundMoney(groupBalance - amount),
        },
      });
    }

    // =====================================================
    // LEGACY INDIVIDUAL CLIENT PAYMENT
    // Kept for compatibility with existing payment records.
    // Does not update the invoices table.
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
          .select("id, total_due")
          .eq("id", invoiceId)
          .maybeSingle();

      if (invoiceError) throw invoiceError;
      if (!invoice) return jsonError("Invoice not found.", 404);

      const [
        existingPaymentsResult,
        existingAllocationsResult,
      ] = await Promise.all([
        supabaseAdmin
          .from("client_payments")
          .select("amount")
          .eq("invoice_id", invoiceId),

        supabaseAdmin
          .from("client_payment_allocations")
          .select("amount")
          .eq("invoice_id", invoiceId),
      ]);

      if (existingPaymentsResult.error) {
        throw existingPaymentsResult.error;
      }

      if (existingAllocationsResult.error) {
        throw existingAllocationsResult.error;
      }

      const alreadyPaid =
        (existingPaymentsResult.data ?? []).reduce(
          (sum, payment) =>
            sum + Number(payment.amount || 0),
          0
        ) +
        (existingAllocationsResult.data ?? []).reduce(
          (sum, allocation) =>
            sum + Number(allocation.amount || 0),
          0
        );

      const remaining = Math.max(
        0,
        roundMoney(Number(invoice.total_due || 0) - alreadyPaid)
      );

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

      return NextResponse.json({
        success: true,
        data: {
          payment,
          invoice_id: invoiceId,
          total_paid: roundMoney(alreadyPaid + amount),
          balance_due: roundMoney(remaining - amount),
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
      if (!employee) return jsonError("Employee not found.", 404);

      if (scheduleId) {
        const { data: schedule, error: scheduleError } =
          await supabaseAdmin
            .from("schedule")
            .select("id")
            .eq("id", scheduleId)
            .maybeSingle();

        if (scheduleError) throw scheduleError;
        if (!schedule) return jsonError("Schedule not found.", 404);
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
    // EDIT LEGACY INDIVIDUAL CLIENT PAYMENT
    // =====================================================

    if (action === "update-client-payment") {
      const paymentId = validId(body.paymentId);
      const amount = validAmount(body.amount);
      const paymentDate = validDate(body.paymentDate);
      const paymentMethod = validPaymentMethod(body.paymentMethod);

      if (!paymentId || !amount || !paymentDate || !paymentMethod) {
        return jsonError("Payment, amount, date and method are required.");
      }

      const { data: existing, error: existingError } = await supabaseAdmin
        .from("client_payments")
        .select("*")
        .eq("id", paymentId)
        .maybeSingle();

      if (existingError) throw existingError;
      if (!existing) return jsonError("Client payment not found.", 404);

      const invoiceId = Number(existing.invoice_id);

      const [
        invoiceResult,
        otherPaymentsResult,
        allocationsResult,
      ] = await Promise.all([
        supabaseAdmin
          .from("invoices")
          .select("id, total_due")
          .eq("id", invoiceId)
          .maybeSingle(),

        supabaseAdmin
          .from("client_payments")
          .select("amount")
          .eq("invoice_id", invoiceId)
          .neq("id", paymentId),

        supabaseAdmin
          .from("client_payment_allocations")
          .select("amount")
          .eq("invoice_id", invoiceId),
      ]);

      if (invoiceResult.error) throw invoiceResult.error;
      if (otherPaymentsResult.error) throw otherPaymentsResult.error;
      if (allocationsResult.error) throw allocationsResult.error;

      if (!invoiceResult.data) {
        return jsonError("Original invoice not found.", 404);
      }

      const otherPayments = (otherPaymentsResult.data ?? []).reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0
      );

      const allocations = (allocationsResult.data ?? []).reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0
      );

      const remaining = Math.max(
        0,
        roundMoney(
          Number(invoiceResult.data.total_due || 0) -
            otherPayments -
            allocations
        )
      );

      if (amount > remaining + 0.005) {
        return jsonError(
          `Payment exceeds the available invoice balance of $${remaining.toFixed(2)}.`
        );
      }

      const updateData: Record<string, unknown> = {
        amount,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        reference_number: cleanText(body.referenceNumber),
        notes: cleanText(body.notes),
      };

      // Replace proof only when a new proof was uploaded.
      if (cleanText(body.proofPath)) {
        updateData.proof_path = cleanText(body.proofPath);
        updateData.proof_file_name = cleanText(body.proofFileName);
      }

      const { data, error } = await supabaseAdmin
        .from("client_payments")
        .update(updateData)
        .eq("id", paymentId)
        .select()
        .single();

      if (error) throw error;

      return NextResponse.json({
        success: true,
        data,
      });
    }

    // =====================================================
    // DELETE LEGACY INDIVIDUAL CLIENT PAYMENT
    // =====================================================

    if (action === "delete-client-payment") {
      const paymentId = validId(body.paymentId);

      if (!paymentId) {
        return jsonError("A valid payment ID is required.");
      }

      const { data, error } = await supabaseAdmin
        .from("client_payments")
        .delete()
        .eq("id", paymentId)
        .select("id")
        .maybeSingle();

      if (error) throw error;
      if (!data) return jsonError("Client payment not found.", 404);

      return NextResponse.json({
        success: true,
        data,
      });
    }

    // =====================================================
    // EDIT CONSOLIDATED CLIENT PAYMENT
    // =====================================================

    if (action === "update-client-payment-batch") {
      const paymentId = validId(body.paymentId);
      const amount = validAmount(body.amount);
      const paymentDate = validDate(body.paymentDate);
      const paymentMethod = validPaymentMethod(body.paymentMethod);

      if (!paymentId || !amount || !paymentDate || !paymentMethod) {
        return jsonError("Payment, amount, date and method are required.");
      }

      const { data: existing, error: existingError } = await supabaseAdmin
        .from("client_payment_batches")
        .select("id")
        .eq("id", paymentId)
        .maybeSingle();

      if (existingError) throw existingError;
      if (!existing) return jsonError("Consolidated payment not found.", 404);

      const { data, error } = await supabaseAdmin.rpc(
        "update_client_payment_batch",
        {
          p_batch_id: paymentId,
          p_amount: amount,
          p_payment_date: paymentDate,
          p_payment_method: paymentMethod,
          p_reference_number: cleanText(body.referenceNumber),
          p_notes: cleanText(body.notes),
        }
      );

      if (error) throw error;

      return NextResponse.json({
        success: true,
        data,
      });
    }

    // =====================================================
    // DELETE CONSOLIDATED CLIENT PAYMENT
    // =====================================================

    if (action === "delete-client-payment-batch") {
      const paymentId = validId(body.paymentId);

      if (!paymentId) {
        return jsonError("A valid payment ID is required.");
      }

      const { data, error } = await supabaseAdmin
        .from("client_payment_batches")
        .delete()
        .eq("id", paymentId)
        .select("id")
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        return jsonError("Consolidated payment not found.", 404);
      }

      // Its allocations are removed by the database ON DELETE CASCADE.
      return NextResponse.json({
        success: true,
        data,
      });
    }

    // =====================================================
    // EDIT CLEANER PAYMENT
    // =====================================================

    if (action === "update-cleaner-payment") {
      const paymentId = validId(body.paymentId);
      const amount = validAmount(body.amount);
      const paymentDate = validDate(body.paymentDate);
      const paymentMethod = validPaymentMethod(body.paymentMethod);

      if (!paymentId || !amount || !paymentDate || !paymentMethod) {
        return jsonError("Payment, amount, date and method are required.");
      }

      const updateData: Record<string, unknown> = {
        amount,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        reference_number: cleanText(body.referenceNumber),
        notes: cleanText(body.notes),
      };

      // Keep the current proof unless a replacement was uploaded.
      if (cleanText(body.proofPath)) {
        updateData.proof_path = cleanText(body.proofPath);
        updateData.proof_file_name = cleanText(body.proofFileName);
      }

      const { data, error } = await supabaseAdmin
        .from("cleaner_payments")
        .update(updateData)
        .eq("id", paymentId)
        .select()
        .single();

      if (error) throw error;

      return NextResponse.json({
        success: true,
        data,
      });
    }

    // =====================================================
    // DELETE CLEANER PAYMENT
    // =====================================================

    if (action === "delete-cleaner-payment") {
      const paymentId = validId(body.paymentId);

      if (!paymentId) {
        return jsonError("A valid payment ID is required.");
      }

      const { data, error } = await supabaseAdmin
        .from("cleaner_payments")
        .delete()
        .eq("id", paymentId)
        .select("id")
        .maybeSingle();

      if (error) throw error;
      if (!data) return jsonError("Cleaner payment not found.", 404);

      return NextResponse.json({
        success: true,
        data,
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
