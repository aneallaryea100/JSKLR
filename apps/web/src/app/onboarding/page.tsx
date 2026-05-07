"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { RootState } from "@/store";
import { useUpdateTenantSettingsMutation, useInitiateStripeConnectMutation } from "@/store/api/tenantApi";
import { useCreateServiceMutation } from "@/store/api/servicesApi";
import { useCreateStaffMutation, useUpdateStaffAvailabilityMutation } from "@/store/api/staffApi";

// ─── Constants ───────────────────────────────────────────────────────────────

const TIMEZONES = [
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
  "America/Anchorage", "Pacific/Honolulu", "Europe/London", "Europe/Paris",
  "Europe/Berlin", "Europe/Amsterdam", "Europe/Madrid", "Europe/Rome",
  "Asia/Dubai", "Asia/Kolkata", "Asia/Bangkok", "Asia/Singapore",
  "Asia/Tokyo", "Asia/Shanghai", "Australia/Sydney", "Pacific/Auckland",
];

const CURRENCIES = [
  { code: "USD", label: "US Dollar (USD)" },
  { code: "EUR", label: "Euro (EUR)" },
  { code: "GBP", label: "British Pound (GBP)" },
  { code: "CAD", label: "Canadian Dollar (CAD)" },
  { code: "AUD", label: "Australian Dollar (AUD)" },
  { code: "NZD", label: "New Zealand Dollar (NZD)" },
  { code: "SGD", label: "Singapore Dollar (SGD)" },
  { code: "AED", label: "UAE Dirham (AED)" },
  { code: "INR", label: "Indian Rupee (INR)" },
  { code: "JPY", label: "Japanese Yen (JPY)" },
];

const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;
type DayOfWeek = typeof DAYS[number];

const DEFAULT_HOURS: Record<DayOfWeek, { start: string; end: string; enabled: boolean }> = {
  MONDAY:    { start: "09:00", end: "17:00", enabled: true },
  TUESDAY:   { start: "09:00", end: "17:00", enabled: true },
  WEDNESDAY: { start: "09:00", end: "17:00", enabled: true },
  THURSDAY:  { start: "09:00", end: "17:00", enabled: true },
  FRIDAY:    { start: "09:00", end: "17:00", enabled: true },
  SATURDAY:  { start: "09:00", end: "13:00", enabled: false },
  SUNDAY:    { start: "09:00", end: "13:00", enabled: false },
};

// ─── Schemas ─────────────────────────────────────────────────────────────────

const settingsSchema = z.object({
  timezone: z.string().min(1, "Select a timezone"),
  currency: z.string().length(3, "Select a currency"),
});

const serviceSchema = z.object({
  name: z.string().min(2, "At least 2 characters"),
  description: z.string().optional(),
  duration: z.coerce.number().min(5, "Minimum 5 minutes").max(480, "Maximum 8 hours"),
  price: z.coerce.number().min(0, "Cannot be negative"),
});

const staffSchema = z.object({
  name: z.string().min(2, "At least 2 characters"),
  email: z.string().email("Valid email required"),
  password: z.string().min(8, "At least 8 characters"),
  bio: z.string().max(500).optional(),
});

type SettingsForm = z.infer<typeof settingsSchema>;
type ServiceForm = z.infer<typeof serviceSchema>;
type StaffForm = z.infer<typeof staffSchema>;

// ─── Step indicator ──────────────────────────────────────────────────────────

const STEP_LABELS = [
  "Business Setup",
  "First Service",
  "Add Staff",
  "Working Hours",
  "Payments",
];

function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div className="mb-10">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-medium text-slate-700">
          Step {current} of {total}
        </span>
        <span className="text-sm text-slate-500">{STEP_LABELS[current - 1]}</span>
      </div>
      <div className="flex gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-all ${
              i < current ? "bg-purple-600" : "bg-slate-200"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Navigation buttons ───────────────────────────────────────────────────────

function NavButtons({
  onBack,
  onNext,
  onSkip,
  nextLabel = "Continue",
  isLoading,
  showBack,
  showSkip,
}: {
  onBack?: () => void;
  onNext?: () => void;
  onSkip?: () => void;
  nextLabel?: string;
  isLoading?: boolean;
  showBack: boolean;
  showSkip?: boolean;
}) {
  return (
    <div className="flex items-center justify-between mt-8 pt-6 border-t border-slate-100">
      <div>
        {showBack && (
          <button
            type="button"
            onClick={onBack}
            className="text-sm text-slate-500 hover:text-slate-700 transition-colors"
          >
            ← Back
          </button>
        )}
      </div>
      <div className="flex items-center gap-3">
        {showSkip && (
          <button
            type="button"
            onClick={onSkip}
            className="text-sm text-slate-500 hover:text-slate-700 transition-colors"
          >
            Skip for now
          </button>
        )}
        {onNext && (
          <button
            type="button"
            onClick={onNext}
            disabled={isLoading}
            className="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-sm font-medium px-6 py-2.5 rounded-lg transition-colors"
          >
            {isLoading ? "Saving…" : nextLabel}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Step 1: Business Setup ───────────────────────────────────────────────────

function StepBusinessSetup({
  tenantId,
  onNext,
}: {
  tenantId: string;
  onNext: () => void;
}) {
  const [updateSettings, { isLoading }] = useUpdateTenantSettingsMutation();
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors } } = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: { timezone: "America/New_York", currency: "USD" },
  });

  async function onSubmit(data: SettingsForm) {
    try {
      await updateSettings({ id: tenantId, ...data }).unwrap();
      onNext();
    } catch {
      setError("Failed to save settings. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900">Set up your business</h2>
        <p className="text-slate-500 text-sm mt-1">
          These settings control how bookings and payments are displayed.
        </p>
      </div>

      <div className="space-y-5">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Timezone</label>
          <select
            {...register("timezone")}
            className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>{tz}</option>
            ))}
          </select>
          {errors.timezone && <p className="text-red-500 text-xs mt-1">{errors.timezone.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Currency</label>
          <select
            {...register("currency")}
            className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>{c.label}</option>
            ))}
          </select>
          {errors.currency && <p className="text-red-500 text-xs mt-1">{errors.currency.message}</p>}
        </div>
      </div>

      {error && (
        <p className="text-red-500 text-sm mt-4">{error}</p>
      )}

      <NavButtons showBack={false} onNext={handleSubmit(onSubmit)} nextLabel="Save & Continue" isLoading={isLoading} />
    </form>
  );
}

// ─── Step 2: First Service ────────────────────────────────────────────────────

function StepFirstService({
  onNext,
  onBack,
}: {
  onNext: (serviceId: string) => void;
  onBack: () => void;
}) {
  const [createService, { isLoading }] = useCreateServiceMutation();
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors } } = useForm<ServiceForm>({
    resolver: zodResolver(serviceSchema),
    defaultValues: { duration: 60, price: 0 },
  });

  async function onSubmit(data: ServiceForm) {
    try {
      const result = await createService(data).unwrap();
      onNext(result.service.id);
    } catch {
      setError("Failed to create service. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900">Add your first service</h2>
        <p className="text-slate-500 text-sm mt-1">
          Tell customers what they can book with you.
        </p>
      </div>

      <div className="space-y-5">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Service name</label>
          <input
            {...register("name")}
            className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            placeholder="e.g. Haircut, Consultation, 60-min Massage"
          />
          {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Description <span className="text-slate-400 font-normal">(optional)</span>
          </label>
          <textarea
            {...register("description")}
            rows={2}
            className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
            placeholder="Brief description of what's included…"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Duration (minutes)</label>
            <input
              {...register("duration")}
              type="number"
              min={5}
              max={480}
              className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            {errors.duration && <p className="text-red-500 text-xs mt-1">{errors.duration.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Price</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">$</span>
              <input
                {...register("price")}
                type="number"
                min={0}
                step="0.01"
                className="w-full border border-slate-300 rounded-lg pl-7 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder="0.00"
              />
            </div>
            {errors.price && <p className="text-red-500 text-xs mt-1">{errors.price.message}</p>}
          </div>
        </div>
      </div>

      {error && <p className="text-red-500 text-sm mt-4">{error}</p>}

      <NavButtons
        showBack
        onBack={onBack}
        onNext={handleSubmit(onSubmit)}
        nextLabel="Save & Continue"
        isLoading={isLoading}
      />
    </form>
  );
}

// ─── Step 3: Add Staff ────────────────────────────────────────────────────────

function StepAddStaff({
  serviceId,
  onNext,
  onBack,
  onSkip,
}: {
  serviceId: string;
  onNext: (staffId: string) => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  const [createStaff, { isLoading }] = useCreateStaffMutation();
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors } } = useForm<StaffForm>({
    resolver: zodResolver(staffSchema),
  });

  async function onSubmit(data: StaffForm) {
    try {
      const result = await createStaff({ ...data, serviceIds: [serviceId] }).unwrap();
      onNext(result.staff.id);
    } catch (err: any) {
      setError(err?.data?.error ?? "Failed to create staff member.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900">Add a staff member</h2>
        <p className="text-slate-500 text-sm mt-1">
          Staff members can be assigned services and have their own schedules.
        </p>
      </div>

      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Full name</label>
            <input
              {...register("name")}
              className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="Alex Johnson"
            />
            {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
            <input
              {...register("email")}
              type="email"
              className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="alex@example.com"
            />
            {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Temporary password</label>
          <input
            {...register("password")}
            type="password"
            className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            placeholder="They can change this later"
          />
          {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Bio <span className="text-slate-400 font-normal">(optional)</span>
          </label>
          <textarea
            {...register("bio")}
            rows={2}
            className="w-full border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
            placeholder="Short bio shown to customers…"
          />
        </div>
      </div>

      {error && <p className="text-red-500 text-sm mt-4">{error}</p>}

      <NavButtons
        showBack
        onBack={onBack}
        showSkip
        onSkip={onSkip}
        onNext={handleSubmit(onSubmit)}
        nextLabel="Save & Continue"
        isLoading={isLoading}
      />
    </form>
  );
}

// ─── Step 4: Working Hours ────────────────────────────────────────────────────

function StepWorkingHours({
  staffId,
  onNext,
  onBack,
  onSkip,
}: {
  staffId: string | null;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  const [updateAvailability, { isLoading }] = useUpdateStaffAvailabilityMutation();
  const [hours, setHours] = useState(DEFAULT_HOURS);
  const [error, setError] = useState("");

  function toggle(day: DayOfWeek) {
    setHours((h) => ({ ...h, [day]: { ...h[day], enabled: !h[day].enabled } }));
  }

  function setTime(day: DayOfWeek, field: "start" | "end", value: string) {
    setHours((h) => ({ ...h, [day]: { ...h[day], [field]: value } }));
  }

  async function handleSave() {
    if (!staffId) { onNext(); return; }

    const availability = DAYS.filter((d) => hours[d].enabled).map((d) => ({
      dayOfWeek: d,
      startTime: hours[d].start,
      endTime: hours[d].end,
      isActive: true,
    }));

    try {
      await updateAvailability({ id: staffId, availability }).unwrap();
      onNext();
    } catch {
      setError("Failed to save availability. Please try again.");
    }
  }

  if (!staffId) {
    return (
      <div>
        <div className="mb-6">
          <h2 className="text-xl font-bold text-slate-900">Working hours</h2>
          <p className="text-slate-500 text-sm mt-1">
            No staff member was added, so you can set availability later in the dashboard.
          </p>
        </div>
        <NavButtons showBack onBack={onBack} showSkip onSkip={onSkip} onNext={onNext} nextLabel="Continue" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900">Set working hours</h2>
        <p className="text-slate-500 text-sm mt-1">
          When is your staff member available to take bookings?
        </p>
      </div>

      <div className="space-y-2">
        {DAYS.map((day) => (
          <div
            key={day}
            className={`flex items-center gap-4 rounded-lg px-4 py-3 border transition-colors ${
              hours[day].enabled ? "border-purple-200 bg-purple-50/40" : "border-slate-200 bg-slate-50/40"
            }`}
          >
            <button
              type="button"
              onClick={() => toggle(day)}
              className={`w-9 h-5 rounded-full transition-colors relative flex-shrink-0 ${
                hours[day].enabled ? "bg-purple-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                  hours[day].enabled ? "translate-x-4" : "translate-x-0.5"
                }`}
              />
            </button>

            <span className="text-sm font-medium text-slate-700 w-24">
              {day.charAt(0) + day.slice(1).toLowerCase()}
            </span>

            {hours[day].enabled ? (
              <div className="flex items-center gap-2 ml-auto">
                <input
                  type="time"
                  value={hours[day].start}
                  onChange={(e) => setTime(day, "start", e.target.value)}
                  className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
                <span className="text-slate-400 text-sm">to</span>
                <input
                  type="time"
                  value={hours[day].end}
                  onChange={(e) => setTime(day, "end", e.target.value)}
                  className="border border-slate-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            ) : (
              <span className="ml-auto text-sm text-slate-400">Closed</span>
            )}
          </div>
        ))}
      </div>

      {error && <p className="text-red-500 text-sm mt-4">{error}</p>}

      <NavButtons
        showBack
        onBack={onBack}
        showSkip
        onSkip={onSkip}
        onNext={handleSave}
        nextLabel="Save & Continue"
        isLoading={isLoading}
      />
    </div>
  );
}

// ─── Step 5: Payments ─────────────────────────────────────────────────────────

function StepPayments({
  tenantId,
  onBack,
  onFinish,
}: {
  tenantId: string;
  onBack: () => void;
  onFinish: () => void;
}) {
  const [initiateStripe, { isLoading }] = useInitiateStripeConnectMutation();
  const [error, setError] = useState("");

  async function handleConnect() {
    try {
      const result = await initiateStripe(tenantId).unwrap();
      window.location.href = result.url;
    } catch {
      setError("Could not connect to Stripe. You can try again from the dashboard settings.");
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900">Connect payments</h2>
        <p className="text-slate-500 text-sm mt-1">
          Accept deposits and full payments directly to your bank via Stripe.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
            S
          </div>
          <div>
            <p className="font-medium text-slate-900">Stripe Connect</p>
            <p className="text-sm text-slate-500 mt-0.5">
              Payments go directly into your bank account. JSKLR never holds your funds.
            </p>
          </div>
        </div>

        <ul className="space-y-1.5 text-sm text-slate-600">
          {[
            "Customers pay at booking or leave a deposit",
            "Instant payouts to your bank account",
            "Stripe handles fraud and chargebacks",
          ].map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span className="text-green-500">✓</span>
              {item}
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={handleConnect}
          disabled={isLoading}
          className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm transition-colors"
        >
          {isLoading ? "Redirecting to Stripe…" : "Connect Stripe"}
        </button>
      </div>

      {error && <p className="text-red-500 text-sm mt-4">{error}</p>}

      <NavButtons
        showBack
        onBack={onBack}
        showSkip
        onSkip={onFinish}
        onNext={undefined}
      />
    </div>
  );
}

// ─── Root wizard ──────────────────────────────────────────────────────────────

export default function OnboardingPage() {
  const router = useRouter();
  const user = useSelector((state: RootState) => state.auth.user);
  const tenantId = user?.tenantId ?? "";

  const [step, setStep] = useState(1);
  const [createdServiceId, setCreatedServiceId] = useState<string | null>(null);
  const [createdStaffId, setCreatedStaffId] = useState<string | null>(null);

  const TOTAL_STEPS = 5;

  function finish() {
    router.push("/dashboard/overview");
  }

  if (!tenantId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-500 text-sm">Loading your account…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-start justify-center py-12 px-4">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <span className="font-bold text-2xl tracking-tight text-purple-600">JSKLR</span>
          <p className="text-slate-500 text-sm mt-1">Let&apos;s get your booking page ready</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
          <StepIndicator current={step} total={TOTAL_STEPS} />

          {step === 1 && (
            <StepBusinessSetup
              tenantId={tenantId}
              onNext={() => setStep(2)}
            />
          )}

          {step === 2 && (
            <StepFirstService
              onNext={(id) => { setCreatedServiceId(id); setStep(3); }}
              onBack={() => setStep(1)}
            />
          )}

          {step === 3 && (
            <StepAddStaff
              serviceId={createdServiceId ?? ""}
              onNext={(id) => { setCreatedStaffId(id); setStep(4); }}
              onBack={() => setStep(2)}
              onSkip={() => setStep(4)}
            />
          )}

          {step === 4 && (
            <StepWorkingHours
              staffId={createdStaffId}
              onNext={() => setStep(5)}
              onBack={() => setStep(3)}
              onSkip={() => setStep(5)}
            />
          )}

          {step === 5 && (
            <StepPayments
              tenantId={tenantId}
              onBack={() => setStep(4)}
              onFinish={finish}
            />
          )}
        </div>
      </div>
    </div>
  );
}
