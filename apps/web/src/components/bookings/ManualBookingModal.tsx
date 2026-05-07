"use client";

import { useState, useEffect } from "react";
import { X, Loader2, ChevronRight, Check } from "lucide-react";
import { useListServicesQuery } from "@/store/api/servicesApi";
import { useListStaffQuery } from "@/store/api/staffApi";
import { useGetAvailableSlotsQuery } from "@/store/api/availabilityApi";
import { useCreateManualBookingMutation } from "@/store/api/bookingsApi";
import { formatDuration, formatCurrency } from "@/lib/utils";
import type { Service, Staff } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

interface CustomerForm {
  name: string;
  email: string;
  phone: string;
  notes: string;
}

const STEPS = ["Service & Staff", "Date & Time", "Customer", "Confirm"] as const;
type Step = 0 | 1 | 2 | 3;

export function ManualBookingModal({ open, onClose, onCreated }: Props) {
  const [step, setStep] = useState<Step>(0);
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedStaff, setSelectedStaff] = useState<Staff | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedSlotStart, setSelectedSlotStart] = useState("");
  const [customer, setCustomer] = useState<CustomerForm>({ name: "", email: "", phone: "", notes: "" });
  const [submitError, setSubmitError] = useState("");

  const { data: servicesData, isLoading: loadingServices } = useListServicesQuery();
  const { data: staffData, isLoading: loadingStaff } = useListStaffQuery();

  const canFetchSlots = !!selectedService && !!selectedStaff && !!selectedDate;
  const { data: slotsData, isFetching: fetchingSlots } = useGetAvailableSlotsQuery(
    { serviceId: selectedService?.id ?? "", staffId: selectedStaff?.id, date: selectedDate },
    { skip: !canFetchSlots }
  );

  const [createManualBooking, { isLoading: isSubmitting }] = useCreateManualBookingMutation();

  // Reset when closed
  useEffect(() => {
    if (!open) {
      setStep(0);
      setSelectedService(null);
      setSelectedStaff(null);
      setSelectedDate("");
      setSelectedSlotStart("");
      setCustomer({ name: "", email: "", phone: "", notes: "" });
      setSubmitError("");
    }
  }, [open]);

  // Close on Escape
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (open) document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  // Filter staff who can perform the selected service
  const eligibleStaff =
    staffData?.staff.filter((s) => {
      if (!selectedService) return true;
      if (!s.staffServices || s.staffServices.length === 0) return true;
      return s.staffServices.some((ss) => ss.serviceId === selectedService.id);
    }) ?? [];

  const availableSlots = slotsData?.slots.filter((s) => s.available) ?? [];

  const selectedSlot = slotsData?.slots.find((s) => s.start === selectedSlotStart);

  // Step validation
  const canGoToStep1 = !!selectedService && !!selectedStaff;
  const canGoToStep2 = canGoToStep1 && !!selectedDate && !!selectedSlotStart;
  const canGoToStep3 =
    canGoToStep2 &&
    customer.name.length >= 2 &&
    customer.email.includes("@") &&
    customer.phone.length >= 7;

  async function handleSubmit() {
    if (!selectedService || !selectedStaff || !selectedSlotStart) return;
    setSubmitError("");
    try {
      await createManualBooking({
        serviceId: selectedService.id,
        staffId: selectedStaff.id,
        startTime: selectedSlotStart,
        customerName: customer.name,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        notes: customer.notes || undefined,
      }).unwrap();
      onCreated();
      onClose();
    } catch (err: any) {
      setSubmitError(err?.data?.error ?? "Failed to create booking. Please try again.");
    }
  }

  function formatSlotTime(iso: string) {
    return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }

  const todayStr = new Date().toISOString().split("T")[0];

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-slate-900/50"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="w-full max-w-lg bg-white rounded-2xl shadow-2xl flex flex-col max-h-[90vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">New Walk-in Booking</h2>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <X size={20} />
            </button>
          </div>

          {/* Step indicator */}
          <div className="flex items-center gap-1 px-6 py-3 border-b border-slate-100 bg-slate-50">
            {STEPS.map((label, i) => (
              <div key={label} className="flex items-center gap-1 flex-1">
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 transition-colors ${
                    i < step
                      ? "bg-purple-600 text-white"
                      : i === step
                      ? "bg-purple-100 text-purple-700 ring-2 ring-purple-300"
                      : "bg-slate-200 text-slate-400"
                  }`}
                >
                  {i < step ? <Check size={12} /> : i + 1}
                </div>
                <span
                  className={`text-xs hidden sm:block ${
                    i === step ? "text-purple-700 font-medium" : "text-slate-400"
                  }`}
                >
                  {label}
                </span>
                {i < STEPS.length - 1 && (
                  <ChevronRight size={14} className="text-slate-300 ml-auto" />
                )}
              </div>
            ))}
          </div>

          {/* Body — scrollable */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {/* Step 0: Service & Staff */}
            {step === 0 && (
              <div className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Service</label>
                  {loadingServices ? (
                    <p className="text-sm text-slate-400">Loading services…</p>
                  ) : (
                    <div className="space-y-2">
                      {servicesData?.services.filter((s) => s.isActive).map((s) => (
                        <button
                          key={s.id}
                          onClick={() => {
                            setSelectedService(s);
                            setSelectedStaff(null);
                            setSelectedSlotStart("");
                          }}
                          className={`w-full text-left px-4 py-3 rounded-xl border-2 transition-colors ${
                            selectedService?.id === s.id
                              ? "border-purple-500 bg-purple-50"
                              : "border-slate-200 hover:border-slate-300 bg-white"
                          }`}
                        >
                          <p className="font-medium text-slate-900 text-sm">{s.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {formatDuration(s.duration)} · {formatCurrency(s.price)}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {selectedService && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Staff member</label>
                    {loadingStaff ? (
                      <p className="text-sm text-slate-400">Loading staff…</p>
                    ) : (
                      <div className="space-y-2">
                        {eligibleStaff.filter((s) => s.isActive).map((s) => (
                          <button
                            key={s.id}
                            onClick={() => { setSelectedStaff(s); setSelectedSlotStart(""); }}
                            className={`w-full text-left px-4 py-3 rounded-xl border-2 transition-colors ${
                              selectedStaff?.id === s.id
                                ? "border-purple-500 bg-purple-50"
                                : "border-slate-200 hover:border-slate-300 bg-white"
                            }`}
                          >
                            <p className="font-medium text-slate-900 text-sm">{s.user.name}</p>
                          </button>
                        ))}
                        {eligibleStaff.filter((s) => s.isActive).length === 0 && (
                          <p className="text-sm text-slate-400">No active staff for this service.</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Step 1: Date & Time */}
            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Date</label>
                  <input
                    type="date"
                    min={todayStr}
                    value={selectedDate}
                    onChange={(e) => { setSelectedDate(e.target.value); setSelectedSlotStart(""); }}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                {selectedDate && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Available slots
                    </label>
                    {fetchingSlots ? (
                      <div className="flex items-center gap-2 text-slate-400 text-sm py-4">
                        <Loader2 size={16} className="animate-spin" />
                        Loading slots…
                      </div>
                    ) : availableSlots.length === 0 ? (
                      <p className="text-sm text-slate-400 py-4">
                        No available slots for this date.
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {availableSlots.map((slot) => (
                          <button
                            key={slot.start}
                            onClick={() => setSelectedSlotStart(slot.start)}
                            className={`py-2 px-3 rounded-lg text-sm font-medium border transition-colors ${
                              selectedSlotStart === slot.start
                                ? "bg-purple-600 text-white border-purple-600"
                                : "bg-white text-slate-700 border-slate-200 hover:border-purple-300 hover:bg-purple-50"
                            }`}
                          >
                            {formatSlotTime(slot.start)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Step 2: Customer details */}
            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Full name</label>
                  <input
                    type="text"
                    value={customer.name}
                    onChange={(e) => setCustomer((c) => ({ ...c, name: e.target.value }))}
                    placeholder="Jane Smith"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={customer.email}
                    onChange={(e) => setCustomer((c) => ({ ...c, email: e.target.value }))}
                    placeholder="jane@example.com"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={customer.phone}
                    onChange={(e) => setCustomer((c) => ({ ...c, phone: e.target.value }))}
                    placeholder="+1 555 000 0000"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Notes <span className="text-slate-400">(optional)</span>
                  </label>
                  <textarea
                    value={customer.notes}
                    onChange={(e) => setCustomer((c) => ({ ...c, notes: e.target.value }))}
                    placeholder="Any special requests…"
                    rows={3}
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
                  />
                </div>
              </div>
            )}

            {/* Step 3: Confirm */}
            {step === 3 && selectedService && selectedStaff && selectedSlot && (
              <div className="space-y-4">
                <div className="bg-purple-50 rounded-xl p-4 space-y-3 text-sm">
                  <Row label="Service" value={selectedService.name} />
                  <Row label="Duration" value={formatDuration(selectedService.duration)} />
                  <Row label="Price" value={formatCurrency(selectedService.price)} />
                  <Row label="Staff" value={selectedStaff.user.name} />
                  <Row
                    label="Date"
                    value={new Date(selectedSlot.start).toLocaleDateString("en-US", {
                      weekday: "long",
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  />
                  <Row
                    label="Time"
                    value={`${formatSlotTime(selectedSlot.start)} – ${formatSlotTime(selectedSlot.end)}`}
                  />
                </div>
                <div className="bg-slate-50 rounded-xl p-4 space-y-3 text-sm">
                  <Row label="Customer" value={customer.name} />
                  <Row label="Email" value={customer.email} />
                  <Row label="Phone" value={customer.phone} />
                  {customer.notes && <Row label="Notes" value={customer.notes} />}
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                  This booking will be marked <strong>Confirmed</strong> immediately. No payment
                  collected — settle in person.
                </div>
                {submitError && (
                  <p className="text-sm text-red-600 bg-red-50 rounded-xl px-4 py-3">{submitError}</p>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 gap-3">
            <button
              onClick={() => (step === 0 ? onClose() : setStep((s) => (s - 1) as Step))}
              className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              {step === 0 ? "Cancel" : "Back"}
            </button>

            {step < 3 ? (
              <button
                disabled={
                  (step === 0 && !canGoToStep1) ||
                  (step === 1 && !canGoToStep2) ||
                  (step === 2 && !canGoToStep3)
                }
                onClick={() => setStep((s) => (s + 1) as Step)}
                className="px-5 py-2 text-sm font-medium bg-purple-600 text-white rounded-lg hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Next
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="px-5 py-2 text-sm font-medium bg-purple-600 text-white rounded-lg hover:bg-purple-500 disabled:opacity-60 transition-colors flex items-center gap-2"
              >
                {isSubmitting && <Loader2 size={14} className="animate-spin" />}
                Confirm Booking
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-slate-500 shrink-0">{label}</span>
      <span className="text-slate-900 text-right">{value}</span>
    </div>
  );
}
