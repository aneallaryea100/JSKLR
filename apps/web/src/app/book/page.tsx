"use client";

import { useAppSelector, useAppDispatch } from "@/hooks/useAppDispatch";
import { useListServicesQuery } from "@/store/api/servicesApi";
import { useListStaffQuery } from "@/store/api/staffApi";
import { useGetAvailableSlotsQuery } from "@/store/api/availabilityApi";
import { useCreateBookingMutation } from "@/store/api/bookingsApi";
import {
  selectService,
  selectStaff,
  selectDate,
  selectSlot,
  setCustomerDetails,
  setPayDeposit,
  setBookingCreated,
  setBookingError,
  setBookingLoading,
  setStep,
  resetBookingFlow,
} from "@/store/slices/bookingFlowSlice";
import { formatCurrency, formatDate, formatDuration } from "@/lib/utils";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { useState } from "react";
import { CheckCircle2, ChevronLeft } from "lucide-react";

// ─── Stripe Payment Form ──────────────────────────────────────────────────────

function PaymentForm({
  clientSecret,
  onSuccess,
  bookingContext,
}: {
  clientSecret: string;
  onSuccess: () => void;
  bookingContext: {
    bookingId: string;
    serviceName: string;
    slotStart: string;
    customerEmail: string;
  };
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;

    setIsProcessing(true);
    setError(null);

    const params = new URLSearchParams({
      bookingId: bookingContext.bookingId,
      service: bookingContext.serviceName,
      time: bookingContext.slotStart,
      email: bookingContext.customerEmail,
    });

    const { error: stripeError } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/book/confirmation?${params.toString()}`,
      },
      redirect: "if_required",
    });

    if (stripeError) {
      setError(stripeError.message ?? "Payment failed");
      setIsProcessing(false);
    } else {
      onSuccess();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement />
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}
      <button
        type="submit"
        disabled={!stripe || isProcessing}
        className="w-full bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-medium py-3 rounded-lg transition-colors"
      >
        {isProcessing ? "Processing…" : "Pay & confirm booking"}
      </button>
    </form>
  );
}

// ─── Customer details schema ───────────────────────────────────────────────────

const customerSchema = z.object({
  name: z.string().min(2, "Name required"),
  email: z.string().email("Valid email required"),
  phone: z.string().min(7, "Phone required"),
  notes: z.string().optional(),
});
type CustomerFormData = z.infer<typeof customerSchema>;

// ─── Booking page ─────────────────────────────────────────────────────────────

export default function BookingPage() {
  const dispatch = useAppDispatch();
  const flow = useAppSelector((s) => s.bookingFlow);
  const [paymentDone, setPaymentDone] = useState(false);

  const { data: servicesData } = useListServicesQuery();
  const { data: staffData } = useListStaffQuery();

  const { data: slotsData } = useGetAvailableSlotsQuery(
    {
      serviceId: flow.selectedService?.id ?? "",
      date: flow.selectedDate ?? "",
      staffId: flow.selectedStaff?.id,
    },
    { skip: !flow.selectedService || !flow.selectedDate }
  );

  const [createBooking] = useCreateBookingMutation();

  const customerForm = useForm<CustomerFormData>({
    resolver: zodResolver(customerSchema),
  });

  const [stripePromise] = useState(() =>
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
      ? loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, {
          stripeAccount: flow.stripeAccount ?? undefined,
        })
      : null
  );

  // ── Helpers ────────────────────────────────────────────────────────────────

  const service = flow.selectedService;

  function depositAmount(): number | null {
    if (!service) return null;
    if (service.depositAmount && service.depositAmount > 0) return service.depositAmount;
    return null;
  }

  const deposit = depositAmount();
  const hasDepositOption = deposit !== null && deposit < (service?.price ?? 0);

  async function handlePaymentChoice(payDeposit: boolean) {
    dispatch(setPayDeposit(payDeposit));
    dispatch(setBookingLoading(true));
    try {
      const result = await createBooking({
        serviceId: flow.selectedService!.id,
        staffId: flow.selectedSlot!.staffId,
        startTime: flow.selectedSlot!.start,
        customerName: flow.customerDetails!.name,
        customerEmail: flow.customerDetails!.email,
        customerPhone: flow.customerDetails!.phone,
        notes: flow.customerDetails!.notes || undefined,
        payDeposit,
      }).unwrap();

      dispatch(
        setBookingCreated({
          bookingId: result.booking.id,
          clientSecret: result.clientSecret,
          stripeAccount: result.stripeAccount,
        })
      );
    } catch (err: any) {
      dispatch(setBookingError(err?.data?.error ?? "Failed to create booking"));
    }
  }

  // ── Confirmation screen ────────────────────────────────────────────────────

  if (paymentDone) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center max-w-md px-6">
          <CheckCircle2 className="mx-auto text-emerald-500 mb-4" size={64} />
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Booking confirmed!</h1>
          <p className="text-slate-500 mb-6">
            A confirmation email has been sent to {flow.customerDetails?.email}
          </p>
          <button
            onClick={() => { dispatch(resetBookingFlow()); setPaymentDone(false); }}
            className="bg-purple-600 hover:bg-purple-500 text-white px-6 py-2.5 rounded-lg font-medium"
          >
            Book another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Progress bar */}
      <div className="bg-white border-b border-slate-200 px-4 py-4">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5, 6].map((s) => (
              <div
                key={s}
                className={`flex-1 h-1.5 rounded-full transition-colors ${
                  s <= flow.step ? "bg-purple-600" : "bg-slate-200"
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-slate-400 mt-2">Step {flow.step} of 6</p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-8">

        {/* Step 1: Select service */}
        {flow.step === 1 && (
          <div>
            <h2 className="text-xl font-bold text-slate-900 mb-6">Choose a service</h2>
            <div className="space-y-3">
              {servicesData?.services.map((svc) => (
                <button
                  key={svc.id}
                  onClick={() => dispatch(selectService(svc))}
                  className="w-full bg-white border border-slate-200 hover:border-purple-300 rounded-xl p-4 text-left transition-colors flex items-center justify-between"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{svc.name}</p>
                    {svc.description && (
                      <p className="text-sm text-slate-500 mt-0.5">{svc.description}</p>
                    )}
                    <p className="text-sm text-slate-400 mt-1">{formatDuration(svc.duration)}</p>
                  </div>
                  <div className="text-right shrink-0 ml-4">
                    <p className="font-bold text-purple-600">{formatCurrency(svc.price)}</p>
                    {svc.depositAmount && svc.depositAmount > 0 && (
                      <p className="text-xs text-slate-400">
                        Deposit from {formatCurrency(svc.depositAmount)}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 2: Select staff */}
        {flow.step === 2 && (
          <div>
            <button
              onClick={() => dispatch(setStep(1))}
              className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-6"
            >
              <ChevronLeft size={16} /> Back
            </button>
            <h2 className="text-xl font-bold text-slate-900 mb-6">Choose a team member</h2>
            <div className="space-y-3">
              <button
                onClick={() => dispatch(selectStaff(null))}
                className="w-full bg-white border border-slate-200 hover:border-purple-300 rounded-xl p-4 text-left font-medium text-slate-700"
              >
                Any available staff
              </button>
              {staffData?.staff
                .filter((s) =>
                  s.staffServices?.some((ss) => ss.serviceId === flow.selectedService?.id)
                )
                .map((s) => (
                  <button
                    key={s.id}
                    onClick={() => dispatch(selectStaff(s))}
                    className="w-full bg-white border border-slate-200 hover:border-purple-300 rounded-xl p-4 text-left flex items-center gap-3"
                  >
                    <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center font-semibold text-purple-600">
                      {s.user.name[0].toUpperCase()}
                    </div>
                    <div>
                      <p className="font-medium text-slate-900">{s.user.name}</p>
                      {s.bio && <p className="text-sm text-slate-500">{s.bio}</p>}
                    </div>
                  </button>
                ))}
            </div>
          </div>
        )}

        {/* Step 3: Date & time */}
        {flow.step === 3 && (
          <div>
            <button
              onClick={() => dispatch(setStep(2))}
              className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-6"
            >
              <ChevronLeft size={16} /> Back
            </button>
            <h2 className="text-xl font-bold text-slate-900 mb-6">Pick a date & time</h2>

            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Select date</label>
              <input
                type="date"
                min={new Date().toISOString().split("T")[0]}
                value={flow.selectedDate ?? ""}
                onChange={(e) => dispatch(selectDate(e.target.value))}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            {flow.selectedDate && (
              <div>
                <h3 className="text-sm font-medium text-slate-700 mb-3">Available times</h3>
                <div className="grid grid-cols-3 gap-2">
                  {slotsData?.slots
                    .filter((slot) => slot.available)
                    .map((slot) => (
                      <button
                        key={`${slot.start}-${slot.staffId}`}
                        onClick={() => dispatch(selectSlot(slot))}
                        className="border border-slate-200 hover:border-purple-400 hover:bg-purple-50 rounded-lg py-2 text-sm font-medium text-slate-700 transition-colors"
                      >
                        {new Date(slot.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </button>
                    ))}
                  {slotsData?.slots.filter((s) => s.available).length === 0 && (
                    <p className="col-span-3 text-slate-400 text-sm py-4">
                      No available slots on this date. Try another day.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 4: Customer details */}
        {flow.step === 4 && (
          <div>
            <button
              onClick={() => dispatch(setStep(3))}
              className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-6"
            >
              <ChevronLeft size={16} /> Back
            </button>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Your details</h2>

            <div className="bg-white rounded-xl border border-slate-200 p-4 mb-6 text-sm">
              <p className="font-medium">{flow.selectedService?.name}</p>
              <p className="text-slate-500">
                {flow.selectedSlot && formatDate(flow.selectedSlot.start)}
                {flow.selectedSlot && ` · ${flow.selectedSlot.staffName}`}
              </p>
              <p className="text-purple-600 font-semibold mt-1">
                {formatCurrency(flow.selectedService?.price ?? 0)}
              </p>
            </div>

            <form
              onSubmit={customerForm.handleSubmit((data) => {
                dispatch(setCustomerDetails({ ...data, notes: data.notes ?? "" }));
              })}
              className="space-y-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Full name</label>
                  <input
                    {...customerForm.register("name")}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                    placeholder="Jane Smith"
                  />
                  {customerForm.formState.errors.name && (
                    <p className="text-red-500 text-xs mt-1">{customerForm.formState.errors.name.message}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    {...customerForm.register("phone")}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                    placeholder="+1 555 000 0000"
                  />
                  {customerForm.formState.errors.phone && (
                    <p className="text-red-500 text-xs mt-1">{customerForm.formState.errors.phone.message}</p>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                <input
                  {...customerForm.register("email")}
                  type="email"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="you@example.com"
                />
                {customerForm.formState.errors.email && (
                  <p className="text-red-500 text-xs mt-1">{customerForm.formState.errors.email.message}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Notes <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <textarea
                  {...customerForm.register("notes")}
                  rows={2}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="Any special requests…"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-purple-600 hover:bg-purple-500 text-white font-medium py-3 rounded-lg"
              >
                Continue →
              </button>
            </form>
          </div>
        )}

        {/* Step 5: Payment choice */}
        {flow.step === 5 && (
          <div>
            <button
              onClick={() => dispatch(setStep(4))}
              className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-6"
            >
              <ChevronLeft size={16} /> Back
            </button>
            <h2 className="text-xl font-bold text-slate-900 mb-2">How would you like to pay?</h2>

            {/* Booking summary */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 mb-6 text-sm">
              <p className="font-medium">{service?.name}</p>
              <p className="text-slate-500">
                {flow.selectedSlot && formatDate(flow.selectedSlot.start)}
                {flow.selectedSlot && ` · ${flow.selectedSlot.staffName}`}
              </p>
              <p className="text-slate-500">{flow.customerDetails?.name} · {flow.customerDetails?.email}</p>
            </div>

            <div className="space-y-3">
              {/* Pay deposit option — only shown if service has a deposit amount */}
              {hasDepositOption && (
                <button
                  onClick={() => handlePaymentChoice(true)}
                  disabled={flow.isLoading}
                  className="w-full bg-white border-2 border-slate-200 hover:border-purple-400 disabled:opacity-50 rounded-xl p-5 text-left transition-colors group"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-semibold text-slate-900 group-hover:text-purple-700">
                        Pay deposit now
                      </p>
                      <p className="text-sm text-slate-500 mt-1">
                        Reserve your spot with a deposit. Pay the remainder at your appointment.
                      </p>
                    </div>
                    <div className="text-right shrink-0 ml-4">
                      <p className="text-2xl font-bold text-purple-600">{formatCurrency(deposit!)}</p>
                      <p className="text-xs text-slate-400">
                        Remaining {formatCurrency((service?.price ?? 0) - deposit!)} on the day
                      </p>
                    </div>
                  </div>
                </button>
              )}

              {/* Pay in full option */}
              <button
                onClick={() => handlePaymentChoice(false)}
                disabled={flow.isLoading}
                className={`w-full bg-white border-2 disabled:opacity-50 rounded-xl p-5 text-left transition-colors group ${
                  hasDepositOption
                    ? "border-slate-200 hover:border-purple-400"
                    : "border-purple-500 bg-purple-50"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold text-slate-900 group-hover:text-purple-700">
                      Pay in full
                    </p>
                    <p className="text-sm text-slate-500 mt-1">
                      Confirm your booking with full payment now.
                    </p>
                  </div>
                  <div className="text-right shrink-0 ml-4">
                    <p className="text-2xl font-bold text-purple-600">
                      {formatCurrency(service?.price ?? 0)}
                    </p>
                  </div>
                </div>
              </button>
            </div>

            {flow.error && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-600 mt-4">
                {flow.error}
              </div>
            )}

            {flow.isLoading && (
              <p className="text-center text-slate-400 text-sm mt-4">Reserving your slot…</p>
            )}
          </div>
        )}

        {/* Step 6: Stripe payment */}
        {flow.step === 6 && flow.clientSecret && (
          <div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Complete payment</h2>

            <div className="bg-white rounded-xl border border-slate-200 p-4 mb-6 text-sm">
              <p className="font-medium">{service?.name}</p>
              <p className="text-slate-500">
                {flow.selectedSlot && formatDate(flow.selectedSlot.start)}
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <p className="text-purple-600 font-bold text-lg">
                  {flow.payDeposit && deposit
                    ? formatCurrency(deposit)
                    : formatCurrency(service?.price ?? 0)}
                </p>
                {flow.payDeposit && deposit && (
                  <p className="text-xs text-slate-400">
                    deposit · {formatCurrency((service?.price ?? 0) - deposit)} remaining on the day
                  </p>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <Elements
                stripe={stripePromise}
                options={{ clientSecret: flow.clientSecret, appearance: { theme: "stripe" } }}
              >
                <PaymentForm
                  clientSecret={flow.clientSecret}
                  onSuccess={() => setPaymentDone(true)}
                  bookingContext={{
                    bookingId: flow.bookingId ?? "",
                    serviceName: service?.name ?? "",
                    slotStart: flow.selectedSlot?.start ?? "",
                    customerEmail: flow.customerDetails?.email ?? "",
                  }}
                />
              </Elements>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
