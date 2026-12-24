
"use client";

import { useEffect, useMemo, useState } from "react";
import { isActiveCleaner } from "@/lib/employee-status";
import { serviceTimeLabels } from "@/lib/communication-format";
import {
  saveSchedule,
  updateSchedule,
} from "@/lib/schedule";

import {
  updateReservation,
  getReservations,
} from "@/lib/reservations";

import {
  getExtras,
  getScheduleExtras,
  saveScheduleExtras,
  deleteScheduleExtras,
} from "@/lib/extras";

type ScheduleFormProps = {
  properties: any[];
  employees: any[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  schedule?: any;
};

type CleanerAssignment = {
  employee_id: string;
  hours_worked: string;
  hourly_pay_rate: string;
};

export default function ScheduleForm({
  properties,
  employees,
  onClose,
  onSaved,
  schedule,
}: ScheduleFormProps) {
  const activeEmployees = employees.filter(isActiveCleaner);
  function inactiveOption(id: string) {
    if (!id || activeEmployees.some(employee => String(employee.id) === id)) return null;
    const employee = employees.find(item => String(item.id) === id);
    return <option value={id} disabled>{employee?.name || "Former cleaner"} (Unavailable)</option>;
  }
  const savedAssignments =
    schedule?.assignments ??
    schedule?.schedule_assignments ??
    [];

  const initialAssignments: CleanerAssignment[] =
    savedAssignments.length > 0
      ? savedAssignments.map((item: any) => ({
          employee_id: String(item.employee_id),
          hours_worked: String(item.hours_worked ?? ""),
          hourly_pay_rate: String(item.hourly_pay_rate ?? ""),
        }))
      : [
          {
            employee_id: schedule?.employee_id
              ? String(schedule.employee_id)
              : "",
            hours_worked: String(schedule?.hours_worked ?? ""),
            hourly_pay_rate: "",
          },
        ];

  const [propertyId, setPropertyId] = useState(
    schedule?.property_id?.toString() || ""
  );

  const [flatRateEmployeeId, setFlatRateEmployeeId] = useState(
    schedule?.employee_id?.toString() || ""
  );

  const [assignments, setAssignments] =
    useState<CleanerAssignment[]>(initialAssignments);

  const [cleaningDate, setCleaningDate] = useState(
    schedule?.cleaning_date || ""
  );

  const [notes, setNotes] = useState(schedule?.notes || "");

  const [serviceType, setServiceType] = useState(
    schedule?.service_type || "Airbnb Cleaning"
  );

  const [startTimeLabel, endTimeLabel] = serviceTimeLabels(serviceType);

  const [billingType, setBillingType] = useState(
    schedule?.billing_type || "flat_rate"
  );

  const [hourlyRate, setHourlyRate] = useState(
    String(schedule?.hourly_rate ?? 28)
  );

  const [cleanerPay, setCleanerPay] = useState(
    schedule?.cleaner_pay?.toString() || ""
  );

  const [companyCharge, setCompanyCharge] = useState(
    schedule?.company_charge?.toString() || ""
  );

  const [checkoutTime, setCheckoutTime] = useState(
    schedule?.checkout_time || ""
  );

  const [checkinTime, setCheckinTime] = useState(
    schedule?.checkin_time || ""
  );

  const [baseCleanerPay, setBaseCleanerPay] = useState(0);
  const [baseCompanyCharge, setBaseCompanyCharge] = useState(0);

  const [loading, setLoading] = useState(false);
  const [extras, setExtras] = useState<any[]>([]);

  const [selectedExtras, setSelectedExtras] = useState<
    {
      id: number;
      quantity: number;
    }[]
  >([]);

  const totalCleanerHours = useMemo(
    () =>
      assignments.reduce(
        (total, item) =>
          total + Math.max(0, Number(item.hours_worked) || 0),
        0
      ),
    [assignments]
  );

  const totalCleanerPay = useMemo(
    () =>
      assignments.reduce(
        (total, item) =>
          total +
          Math.max(0, Number(item.hours_worked) || 0) *
            Math.max(0, Number(item.hourly_pay_rate) || 0),
        0
      ),
    [assignments]
  );

  const ownerHourlyTotal =
    totalCleanerHours * Math.max(0, Number(hourlyRate) || 0);

  function updateAssignment(
    index: number,
    field: keyof CleanerAssignment,
    value: string
  ) {
    setAssignments((current) =>
      current.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  }

  function addCleaner() {
    setAssignments((current) => [
      ...current,
      {
        employee_id: "",
        hours_worked: "",
        hourly_pay_rate: "",
      },
    ]);
  }

  function removeCleaner(index: number) {
    setAssignments((current) =>
      current.length <= 1
        ? current
        : current.filter((_, i) => i !== index)
    );
  }

  useEffect(() => {
    async function loadExtras() {
      try {
        const data = await getExtras();
        setExtras(data ?? []);

        if (schedule?.id) {
          const savedExtras = await getScheduleExtras(schedule.id);

          setSelectedExtras(
            (savedExtras ?? [])
              .filter((extra: any) => extra.extra_id != null)
              .map((extra: any) => ({
                id: Number(extra.extra_id),
                quantity: Number(extra.quantity || 1),
              }))
          );
        } else {
          setSelectedExtras([]);
        }
      } catch (error) {
        console.error("Error loading schedule extras:", error);
      }
    }

    loadExtras();
  }, [schedule?.id]);

  useEffect(() => {
    if (!propertyId) return;

    const property = properties.find(
      (p) => Number(p.id) === Number(propertyId)
    );

    if (!property) return;

    setBaseCleanerPay(Number(property.cleaner_price || 0));
    setBaseCompanyCharge(Number(property.company_price || 0));
  }, [propertyId, properties]);

  // Flat Rate cleaner compensation:
  // property cleaner price + selected cleaner extras.
  useEffect(() => {
    if (billingType !== "flat_rate") return;

    let total = baseCleanerPay;

    selectedExtras.forEach((selected) => {
      const extra = extras.find(
        (item) => Number(item.id) === Number(selected.id)
      );

      if (!extra) return;

      total +=
        Number(extra.cleaner_price || 0) * selected.quantity;
    });

    setCleanerPay(total.toFixed(2));
  }, [
    billingType,
    baseCleanerPay,
    selectedExtras,
    extras,
  ]);

  // Hourly cleaner payroll is calculated from individual assignments.
  useEffect(() => {
    if (billingType === "hourly") {
      setCleanerPay(totalCleanerPay.toFixed(2));
    }
  }, [billingType, totalCleanerPay]);

  // Owner billing is independent from cleaner payroll.
  useEffect(() => {
    if (billingType === "hourly") {
      setCompanyCharge(ownerHourlyTotal.toFixed(2));
      return;
    }

    if (billingType === "custom") return;

    let total = baseCompanyCharge;

    selectedExtras.forEach((selected) => {
      const extra = extras.find(
        (item) => Number(item.id) === Number(selected.id)
      );

      if (!extra) return;

      total +=
        Number(extra.owner_price || 0) * selected.quantity;
    });

    setCompanyCharge(total.toFixed(2));
  }, [
    billingType,
    ownerHourlyTotal,
    baseCompanyCharge,
    selectedExtras,
    extras,
  ]);

  async function handleSave() {
    try {
      if (!propertyId || !cleaningDate) {
        alert("Please select a property and cleaning date.");
        return;
      }

      let normalizedAssignments: {
        employee_id: number;
        hours_worked: number;
        hourly_pay_rate: number;
      }[] = [];

      let primaryCleanerId = 0;

      if (billingType === "hourly") {
        normalizedAssignments = assignments
          .filter((item) => item.employee_id)
          .map((item) => ({
            employee_id: Number(item.employee_id),
            hours_worked: Number(item.hours_worked),
            hourly_pay_rate: Number(item.hourly_pay_rate),
          }));

        if (!normalizedAssignments.length) {
          alert("Please select at least one cleaner.");
          return;
        }

        const employeeIds = normalizedAssignments.map(
          (item) => item.employee_id
        );

        if (new Set(employeeIds).size !== employeeIds.length) {
          alert("Please select each cleaner only once.");
          return;
        }

        for (const item of normalizedAssignments) {
          if (
            !Number.isFinite(item.hours_worked) ||
            item.hours_worked <= 0
          ) {
            alert("Enter valid working hours for every cleaner.");
            return;
          }

          if (
            !Number.isFinite(item.hourly_pay_rate) ||
            item.hourly_pay_rate < 0
          ) {
            alert("Enter a valid hourly pay rate for every cleaner.");
            return;
          }
        }

        const clientRate = Number(hourlyRate);

        if (
          !Number.isFinite(clientRate) ||
          clientRate <= 0
        ) {
          alert("Please enter a valid client hourly rate.");
          return;
        }

        primaryCleanerId =
          normalizedAssignments[0].employee_id;
      } else {
        if (!flatRateEmployeeId) {
          alert("Please select a cleaner.");
          return;
        }

        primaryCleanerId = Number(flatRateEmployeeId);
      }

      if (billingType === "custom") {
        const customPrice = Number(companyCharge);

        if (
          !Number.isFinite(customPrice) ||
          customPrice < 0
        ) {
          alert("Please enter a valid custom price.");
          return;
        }
      }

      setLoading(true);

      const scheduleData = {
        property_id: Number(propertyId),
        employee_id: primaryCleanerId,
        cleaning_date: cleaningDate,
        checkout_time: checkoutTime,
        checkin_time: checkinTime,
        cleaner_pay:
          billingType === "hourly"
            ? Number(totalCleanerPay.toFixed(2))
            : Number(cleanerPay),
        company_charge: Number(companyCharge),
        service_type: serviceType,
        billing_type: billingType,
        cleaner_count:
          billingType === "hourly"
            ? normalizedAssignments.length
            : 1,
        hours_worked:
          billingType === "hourly"
            ? totalCleanerHours
            : null,
        hourly_rate:
          billingType === "hourly"
            ? Number(hourlyRate)
            : null,
        status: schedule?.status || "Scheduled",
        notes,
      };

      if (schedule) {
        await updateSchedule(
          schedule.id,
          scheduleData,
          normalizedAssignments
        );

        await deleteScheduleExtras(schedule.id);
        await saveScheduleExtras(schedule.id, selectedExtras);
      } else {
        const newSchedule = await saveSchedule(
          scheduleData,
          normalizedAssignments
        );

        await deleteScheduleExtras(newSchedule.id);
        await saveScheduleExtras(newSchedule.id, selectedExtras);

        const reservations = await getReservations();

        const reservation = reservations.find(
          (r: any) =>
            Number(r.property_id) === Number(propertyId) &&
            r.check_out === cleaningDate
        );

        if (reservation) {
          const cleaner = employees.find(
            (e) => Number(e.id) === primaryCleanerId
          );

          await updateReservation(reservation.id, {
            assigned_cleaner_id: primaryCleanerId,
            assigned_cleaner_name: cleaner?.name || "",
            cleaning_status: "Assigned",
          });
        }
      }

      await onSaved();
      onClose();
    } catch (error: any) {
      console.error(error);
      alert(error?.message || "Unable to save the cleaning.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-8 rounded-2xl bg-white p-8 shadow-lg">
      <h2 className="mb-6 text-2xl font-bold text-[#173451]">
        {schedule ? "Edit Cleaning" : "Add Cleaning"}
      </h2>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <label className="text-sm font-semibold text-slate-700 md:col-span-2">
          Service Type
          <select
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
            className="mt-1 w-full rounded-xl border p-3"
          >
            <option value="Airbnb Cleaning">Airbnb Cleaning</option>
            <option value="Regular Cleaning">Regular Cleaning</option>
            <option value="Deep Cleaning">Deep Cleaning</option>
            <option value="Move-Out Cleaning">Move-Out Cleaning</option>
            <option value="Office Cleaning">Office Cleaning</option>
            <option value="Other">Other</option>
          </select>
        </label>

        <label className="text-sm font-semibold text-slate-700">
          {startTimeLabel}
          <input
            type="time"
            value={checkoutTime}
            onChange={(e) => setCheckoutTime(e.target.value)}
            className="mt-1 w-full rounded-xl border p-3"
          />
        </label>

        <label className="text-sm font-semibold text-slate-700">
          {endTimeLabel}
          <input
            type="time"
            value={checkinTime}
            onChange={(e) => setCheckinTime(e.target.value)}
            className="mt-1 w-full rounded-xl border p-3"
          />
        </label>

        {schedule && startTimeLabel === "Service start" && <p className="md:col-span-2 text-xs text-slate-500">Confirm that the two previously saved times are the service start and end before sending reminders.</p>}

        <label className="text-sm font-semibold text-slate-700">
          Cleaning Date
          <input
            type="date"
            value={cleaningDate}
            onChange={(e) => setCleaningDate(e.target.value)}
            className="mt-1 w-full rounded-xl border p-3"
          />
        </label>

        <label className="text-sm font-semibold text-slate-700">
          Property
          <select
            value={propertyId}
            onChange={(e) => {
              const id = e.target.value;
              setPropertyId(id);

              const property = properties.find(
                (p) => Number(p.id) === Number(id)
              );

              if (property) {
                const cleaner = Number(
                  property.cleaner_price || 0
                );

                const owner = Number(
                  property.company_price || 0
                );

                setBaseCleanerPay(cleaner);
                setBaseCompanyCharge(owner);

                if (billingType === "flat_rate") {
                  setCompanyCharge(owner.toFixed(2));
                }

                setSelectedExtras([]);
              }
            }}
            className="mt-1 w-full rounded-xl border p-3"
          >
            <option value="">Select Property</option>

            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.name}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm font-semibold text-slate-700">
          Billing Type
          <select
            value={billingType}
            onChange={(e) => setBillingType(e.target.value)}
            className="mt-1 w-full rounded-xl border p-3"
          >
            <option value="flat_rate">Flat Rate</option>
            <option value="hourly">Hourly</option>
            <option value="custom">Custom Price</option>
          </select>
        </label>
      </div>

      {billingType === "hourly" ? (
        <div className="mt-8 rounded-2xl border border-[#d8e8f3] bg-[#f5f9fc] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-[#173451]">
                Cleaning Team
              </h3>
              <p className="text-sm text-slate-500">
                Set the hours and hourly pay separately for each cleaner.
              </p>
            </div>

            <button
              type="button"
              onClick={addCleaner}
              className="rounded-xl bg-[#173451] px-4 py-2 text-sm font-semibold text-white hover:bg-[#244d70]"
            >
              + Add Cleaner
            </button>
          </div>

          <div className="space-y-4">
            {assignments.map((assignment, index) => (
              <div
                key={index}
                className="rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="font-bold text-[#173451]">
                    Cleaner {index + 1}
                  </h4>

                  {assignments.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCleaner(index)}
                      className="text-sm font-semibold text-red-600 hover:text-red-800"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <label className="text-sm font-semibold text-slate-700">
                    Cleaner
                    <select
                      value={assignment.employee_id}
                      onChange={(e) =>
                        updateAssignment(
                          index,
                          "employee_id",
                          e.target.value
                        )
                      }
                      className="mt-1 w-full rounded-xl border p-3"
                    >
                      <option value="">Select Cleaner</option>

                      {inactiveOption(assignment.employee_id)}
                      {activeEmployees
                        .filter(
                          (employee) =>
                            !assignments.some(
                              (item, i) =>
                                i !== index &&
                                Number(item.employee_id) ===
                                  Number(employee.id)
                            )
                        )
                        .map((employee) => (
                          <option
                            key={employee.id}
                            value={employee.id}
                          >
                            {employee.name}
                          </option>
                        ))}
                    </select>
                  </label>

                  <label className="text-sm font-semibold text-slate-700">
                    Hours Worked
                    <input
                      type="number"
                      min="0.25"
                      step="0.25"
                      value={assignment.hours_worked}
                      onChange={(e) =>
                        updateAssignment(
                          index,
                          "hours_worked",
                          e.target.value
                        )
                      }
                      placeholder="e.g. 5"
                      className="mt-1 w-full rounded-xl border p-3"
                    />
                  </label>

                  <label className="text-sm font-semibold text-slate-700">
                    Pay per Hour ($)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={assignment.hourly_pay_rate}
                      onChange={(e) =>
                        updateAssignment(
                          index,
                          "hourly_pay_rate",
                          e.target.value
                        )
                      }
                      placeholder="Enter rate"
                      className="mt-1 w-full rounded-xl border p-3"
                    />
                  </label>
                </div>

                <div className="mt-3 flex justify-between rounded-lg bg-slate-50 p-3 text-sm">
                  <span className="text-slate-600">
                    Cleaner {index + 1} pay
                  </span>

                  <strong className="text-[#173451]">
                    $
                    {(
                      (Number(assignment.hours_worked) || 0) *
                      (Number(assignment.hourly_pay_rate) || 0)
                    ).toFixed(2)}
                  </strong>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl bg-white p-4">
              <p className="text-sm text-slate-500">
                Total cleaners
              </p>
              <p className="text-2xl font-bold text-[#173451]">
                {assignments.filter((item) => item.employee_id).length}
              </p>
            </div>

            <div className="rounded-xl bg-white p-4">
              <p className="text-sm text-slate-500">
                Total team hours
              </p>
              <p className="text-2xl font-bold text-[#173451]">
                {totalCleanerHours.toFixed(2)}
              </p>
            </div>

            <div className="rounded-xl bg-white p-4 md:col-span-2">
              <p className="text-sm text-slate-500">
                Total cleaner payroll
              </p>
              <p className="text-2xl font-bold text-[#2EAAA5]">
                ${totalCleanerPay.toFixed(2)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Calculated from each cleaner's own hours and hourly pay rate.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <label className="mt-8 block text-sm font-semibold text-slate-700">
          Cleaner
          <select
            value={flatRateEmployeeId}
            onChange={(e) =>
              setFlatRateEmployeeId(e.target.value)
            }
            className="mt-1 w-full rounded-xl border p-3"
          >
            <option value="">Select Cleaner</option>

            {inactiveOption(flatRateEmployeeId)}
            {activeEmployees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {billingType === "hourly" && (
        <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-5">
          <h3 className="mb-3 font-bold text-[#173451]">
            Owner Billing
          </h3>

          <label className="block text-sm font-semibold text-slate-700">
            Hourly rate charged to client ($)
            <input
              type="number"
              min="0"
              step="0.01"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              className="mt-1 w-full rounded-xl border bg-white p-3"
            />
          </label>

          <div className="mt-3 rounded-lg bg-white p-4">
            <div className="flex justify-between text-sm">
              <span>Total team hours</span>
              <strong>{totalCleanerHours.toFixed(2)}</strong>
            </div>

            <div className="mt-2 flex justify-between text-sm">
              <span>Client hourly rate</span>
              <strong>
                ${Number(hourlyRate || 0).toFixed(2)}
              </strong>
            </div>

            <div className="mt-3 flex justify-between border-t pt-3">
              <span className="font-bold text-[#173451]">
                Client total
              </span>
              <strong className="text-xl text-blue-700">
                ${ownerHourlyTotal.toFixed(2)}
              </strong>
            </div>
          </div>

          <p className="mt-2 text-xs text-slate-500">
            This is the amount charged to the owner. It is separate
            from the cleaners' individual pay.
          </p>
        </div>
      )}

      {billingType === "custom" && (
        <label className="mt-5 block text-sm font-semibold text-slate-700">
          Agreed Custom Price ($)
          <input
            type="number"
            min="0"
            step="0.01"
            value={companyCharge}
            onChange={(e) => setCompanyCharge(e.target.value)}
            className="mt-1 w-full rounded-xl border p-3"
          />
        </label>
      )}

      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="text-sm font-semibold text-slate-700">
          Total Cleaner Pay
          <input
            value={
              billingType === "hourly"
                ? totalCleanerPay.toFixed(2)
                : cleanerPay
            }
            disabled
            className="mt-1 w-full rounded-xl border bg-gray-100 p-3"
          />
        </label>

        <label className="text-sm font-semibold text-slate-700">
          Company Charge
          <input
            value={companyCharge}
            disabled={billingType !== "custom"}
            onChange={(e) => setCompanyCharge(e.target.value)}
            className="mt-1 w-full rounded-xl border bg-gray-100 p-3"
          />
        </label>
      </div>

      <div className="col-span-2 mt-8">
        <h3 className="mb-3 text-lg font-bold text-[#173451]">
          Extras
        </h3>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {extras.map((extra) => {
            const selected = selectedExtras.find(
              (item) => Number(item.id) === Number(extra.id)
            );

            return (
              <label
                key={extra.id}
                className="flex cursor-pointer items-center gap-3 rounded-xl border p-3 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={Boolean(selected)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedExtras((current) => [
                        ...current,
                        {
                          id: Number(extra.id),
                          quantity: 1,
                        },
                      ]);
                    } else {
                      setSelectedExtras((current) =>
                        current.filter(
                          (item) =>
                            Number(item.id) !== Number(extra.id)
                        )
                      );
                    }
                  }}
                />

                <div className="flex-1">
                  <p className="font-medium">{extra.name}</p>

                  <p className="text-sm text-gray-500">
                    👤 +$
                    {Number(extra.cleaner_price || 0).toFixed(2)}
                    {" • "}
                    🏠 +$
                    {Number(extra.owner_price || 0).toFixed(2)}
                  </p>

                  {selected && (
                    <div className="mt-3 flex items-center gap-3">
                      <button
                        type="button"
                        aria-label={`Decrease ${extra.name} quantity`}
                        className="h-8 w-8 rounded-full bg-gray-200 hover:bg-gray-300"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();

                          setSelectedExtras((current) =>
                            current.map((item) =>
                              Number(item.id) === Number(extra.id)
                                ? {
                                    ...item,
                                    quantity: Math.max(
                                      1,
                                      item.quantity - 1
                                    ),
                                  }
                                : item
                            )
                          );
                        }}
                      >
                        −
                      </button>

                      <span className="text-lg font-bold">
                        {selected.quantity}
                      </span>

                      <button
                        type="button"
                        aria-label={`Increase ${extra.name} quantity`}
                        className="h-8 w-8 rounded-full bg-[#3698D4] text-white hover:bg-[#23649D]"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();

                          setSelectedExtras((current) =>
                            current.map((item) =>
                              Number(item.id) === Number(extra.id)
                                ? {
                                    ...item,
                                    quantity: item.quantity + 1,
                                  }
                                : item
                            )
                          );
                        }}
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      </div>

      <label className="mt-6 block text-sm font-semibold text-slate-700">
        Notes
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes..."
          className="mt-1 h-32 w-full rounded-xl border p-3"
        />
      </label>

      <button
        type="button"
        onClick={handleSave}
        disabled={loading}
        className="mt-6 w-full rounded-2xl bg-[#173451] py-4 font-semibold text-white transition-all duration-300 hover:bg-[#244d70] disabled:bg-gray-400"
      >
        {loading
          ? "Saving..."
          : schedule
            ? "Update Cleaning"
            : "Save Cleaning"}
      </button>
    </div>
  );
}
