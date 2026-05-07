"use client";

import { useState } from "react";
import { useListPaymentsQuery, useRefundBookingMutation } from "@/store/api/paymentsApi";
import { formatCurrency, formatDate, API_URL } from "@/lib/utils";
import { useAppSelector } from "@/hooks/useAppDispatch";
import type { PaymentStatus } from "@/types";

const STATUS_COLORS: Record<PaymentStatus, string> = {
  PENDING: "bg-yellow-50 text-yellow-700",
  SUCCEEDED: "bg-emerald-50 text-emerald-700",
  FAILED: "bg-red-50 text-red-600",
  REFUNDED: "bg-slate-100 text-slate-500",
  PARTIALLY_REFUNDED: "bg-orange-50 text-orange-600",
};

export default function PaymentsPage() {
  const [page, setPage] = useState(1);
  const token = useAppSelector((s) => s.auth.accessToken);
  const { data, isLoading } = useListPaymentsQuery({ page, limit: 20 });
  const [refund, { isLoading: refunding }] = useRefundBookingMutation();

  async function handleExport() {
    const res = await fetch(`${API_URL}/api/payments/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "payments.csv";
    a.click();
  }

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
        <button
          onClick={handleExport}
          className="border border-slate-300 hover:bg-slate-50 px-4 py-2 rounded-lg text-sm font-medium"
        >
          Export CSV
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-slate-400">Loading payments...</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50">
                {["Customer", "Service", "Amount", "Type", "Status", "Date", "Actions"].map(
                  (h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.payments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-sm text-slate-900">{p.booking?.customerName}</p>
                    <p className="text-xs text-slate-400">{p.booking?.customerEmail}</p>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-700">{p.booking?.service?.name}</td>
                  <td className="px-4 py-3 font-semibold text-sm text-slate-900">
                    {formatCurrency(p.amount, p.currency.toUpperCase())}
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                      {p.isDeposit ? "Deposit" : "Full"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_COLORS[p.status]}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-500">{formatDate(p.createdAt)}</td>
                  <td className="px-4 py-3">
                    {p.status === "SUCCEEDED" && (
                      <button
                        disabled={refunding}
                        onClick={() => refund({ bookingId: p.bookingId })}
                        className="text-xs text-red-600 hover:underline disabled:opacity-50"
                      >
                        Refund
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {data?.payments.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    No payments yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {data && data.meta.totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-slate-500">
            {data.meta.total} total payments
          </p>
          <div className="flex gap-2">
            <button
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={page === data.meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
