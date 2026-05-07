"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAppSelector } from "@/hooks/useAppDispatch";
import {
  useUpdateTenantMutation,
  useUpdateTenantSettingsMutation,
  useInitiateStripeConnectMutation,
} from "@/store/api/tenantApi";
import { ExternalLink } from "lucide-react";

const businessSchema = z.object({
  name: z.string().min(2),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  customDomain: z.string().optional().nullable(),
});

const settingsSchema = z.object({
  currency: z.string().length(3),
  timezone: z.string(),
  depositPercentage: z.coerce.number().min(0).max(100),
  cancellationPolicy: z.string().max(1000),
  bufferTime: z.coerce.number().min(0).max(120),
  emailNotifications: z.boolean(),
  smsNotifications: z.boolean(),
  requireDeposit: z.boolean(),
});

type BusinessFormData = z.infer<typeof businessSchema>;
type SettingsFormData = z.infer<typeof settingsSchema>;

export default function SettingsPage() {
  const tenant = useAppSelector((s) => s.tenant.current);
  const [updateTenant, { isLoading: saving }] = useUpdateTenantMutation();
  const [updateSettings, { isLoading: savingSettings }] = useUpdateTenantSettingsMutation();
  const [connectStripe, { isLoading: connectingStripe }] = useInitiateStripeConnectMutation();

  const businessForm = useForm<BusinessFormData>({
    resolver: zodResolver(businessSchema),
    defaultValues: {
      name: tenant?.name ?? "",
      primaryColor: tenant?.primaryColor ?? "#6366f1",
      customDomain: tenant?.customDomain ?? "",
    },
  });

  const settingsForm = useForm<SettingsFormData>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      currency: tenant?.settings?.currency ?? "USD",
      timezone: tenant?.settings?.timezone ?? "UTC",
      depositPercentage: tenant?.settings?.depositPercentage ?? 0,
      cancellationPolicy: tenant?.settings?.cancellationPolicy ?? "",
      bufferTime: tenant?.settings?.bufferTime ?? 0,
      emailNotifications: tenant?.settings?.emailNotifications ?? true,
      smsNotifications: tenant?.settings?.smsNotifications ?? false,
      requireDeposit: tenant?.settings?.requireDeposit ?? false,
    },
  });

  async function saveBusinessInfo(data: BusinessFormData) {
    if (!tenant) return;
    await updateTenant({ id: tenant.id, ...data }).unwrap();
  }

  async function saveSettings(data: SettingsFormData) {
    if (!tenant) return;
    await updateSettings({ id: tenant.id, ...data }).unwrap();
  }

  async function handleStripeConnect() {
    if (!tenant) return;
    const result = await connectStripe(tenant.id).unwrap();
    window.location.href = result.url;
  }

  if (!tenant) return <div className="p-8 text-slate-400">Loading settings...</div>;

  return (
    <div className="p-8 max-w-3xl mx-auto space-y-8">
      <h1 className="text-2xl font-bold text-slate-900">Settings</h1>

      {/* Business Info */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-900 mb-4">Business Information</h2>
        <form onSubmit={businessForm.handleSubmit(saveBusinessInfo)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Business name</label>
            <input
              {...businessForm.register("name")}
              className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Brand color</label>
            <div className="flex items-center gap-2">
              <input
                {...businessForm.register("primaryColor")}
                type="color"
                className="h-10 w-16 border border-slate-300 rounded-lg cursor-pointer"
              />
              <input
                {...businessForm.register("primaryColor")}
                className="flex-1 border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder="#6366f1"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Custom domain (optional)
            </label>
            <input
              {...businessForm.register("customDomain")}
              className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="bookings.yourbusiness.com"
            />
            <p className="text-xs text-slate-400 mt-1">
              Add a CNAME record pointing to <code>jsklr.com</code>
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </form>
      </section>

      {/* Booking Settings */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-900 mb-4">Booking Settings</h2>
        <form onSubmit={settingsForm.handleSubmit(saveSettings)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Currency</label>
              <select
                {...settingsForm.register("currency")}
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="USD">USD — US Dollar</option>
                <option value="GBP">GBP — British Pound</option>
                <option value="EUR">EUR — Euro</option>
                <option value="CAD">CAD — Canadian Dollar</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Buffer time (min)</label>
              <input
                {...settingsForm.register("bufferTime")}
                type="number"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <p className="text-xs text-slate-400 mt-1">Time between bookings</p>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Deposit %</label>
            <input
              {...settingsForm.register("depositPercentage")}
              type="number"
              min={0}
              max={100}
              className="w-48 border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Cancellation policy</label>
            <textarea
              {...settingsForm.register("cancellationPolicy")}
              rows={2}
              className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...settingsForm.register("emailNotifications")} className="rounded" />
              Email notifications
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...settingsForm.register("smsNotifications")} className="rounded" />
              SMS notifications
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...settingsForm.register("requireDeposit")} className="rounded" />
              Require deposit
            </label>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            {savingSettings ? "Saving..." : "Save settings"}
          </button>
        </form>
      </section>

      {/* Stripe Connect */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-900 mb-1">Stripe Payments</h2>
        <p className="text-sm text-slate-500 mb-4">
          Connect your Stripe account to accept payments and receive payouts.
        </p>
        {tenant.stripeOnboarded ? (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full">
              <span className="w-2 h-2 bg-emerald-500 rounded-full" />
              Connected
            </span>
          </div>
        ) : (
          <button
            onClick={handleStripeConnect}
            disabled={connectingStripe}
            className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-700 disabled:opacity-50 text-white px-4 py-2.5 rounded-lg text-sm font-medium"
          >
            <ExternalLink size={16} />
            {connectingStripe ? "Redirecting..." : "Connect Stripe account"}
          </button>
        )}
      </section>
    </div>
  );
}
