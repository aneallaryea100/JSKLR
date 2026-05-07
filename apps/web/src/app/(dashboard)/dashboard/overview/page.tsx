"use client";

import { useAppSelector } from "@/hooks/useAppDispatch";
import { useGetTenantAnalyticsQuery } from "@/store/api/tenantApi";
import { formatCurrency, formatDate } from "@/lib/utils";
import { BookOpen, TrendingUp, Calendar, DollarSign } from "lucide-react";

export default function OverviewPage() {
  const tenant = useAppSelector((s) => s.tenant.current);
  const { data, isLoading } = useGetTenantAnalyticsQuery(tenant?.id ?? "", {
    skip: !tenant?.id,
  });

  if (isLoading) {
    return (
      <div className="p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-slate-200 rounded w-48" />
          <div className="grid grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-32 bg-slate-200 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const stats = [
    {
      label: "Bookings today",
      value: data?.bookings.today ?? 0,
      icon: BookOpen,
      color: "text-blue-600 bg-blue-50",
    },
    {
      label: "Bookings this month",
      value: data?.bookings.month ?? 0,
      icon: Calendar,
      color: "text-purple-600 bg-purple-50",
    },
    {
      label: "Revenue today",
      value: formatCurrency(data?.revenue.today ?? 0),
      icon: DollarSign,
      color: "text-emerald-600 bg-emerald-50",
    },
    {
      label: "Revenue this month",
      value: formatCurrency(data?.revenue.month ?? 0),
      icon: TrendingUp,
      color: "text-orange-600 bg-orange-50",
    },
  ];

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">
          Welcome back{tenant ? `, ${tenant.name}` : ""}
        </h1>
        <p className="text-slate-500 mt-1">Here&apos;s what&apos;s happening with your business</p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl border border-slate-200 p-5">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${stat.color}`}>
              <stat.icon size={20} />
            </div>
            <p className="text-2xl font-bold text-slate-900">{stat.value}</p>
            <p className="text-sm text-slate-500 mt-0.5">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming bookings */}
        <div className="bg-white rounded-xl border border-slate-200">
          <div className="px-6 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">Upcoming Bookings</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {data?.upcomingBookings.length === 0 && (
              <p className="px-6 py-8 text-center text-slate-400 text-sm">No upcoming bookings</p>
            )}
            {data?.upcomingBookings.map((booking) => (
              <div key={booking.id} className="px-6 py-4 flex items-center justify-between">
                <div>
                  <p className="font-medium text-sm text-slate-900">{booking.customerName}</p>
                  <p className="text-xs text-slate-500">{booking.service?.name}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-slate-700">{formatDate(booking.startTime)}</p>
                  <span className="inline-block text-xs bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full">
                    {booking.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent payments */}
        <div className="bg-white rounded-xl border border-slate-200">
          <div className="px-6 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">Recent Payments</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {data?.recentPayments.length === 0 && (
              <p className="px-6 py-8 text-center text-slate-400 text-sm">No payments yet</p>
            )}
            {data?.recentPayments.map((payment) => (
              <div key={payment.id} className="px-6 py-4 flex items-center justify-between">
                <div>
                  <p className="font-medium text-sm text-slate-900">
                    {payment.booking?.customerName}
                  </p>
                  <p className="text-xs text-slate-500">{payment.booking?.service?.name}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-sm text-emerald-600">
                    {formatCurrency(payment.amount, payment.currency.toUpperCase())}
                  </p>
                  <p className="text-xs text-slate-400">{formatDate(payment.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
