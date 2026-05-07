"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import {
  useListBookingsQuery,
  useUpdateBookingStatusMutation,
} from "@/store/api/bookingsApi";
import { BookingSlideOver } from "@/components/bookings/BookingSlideOver";
import { ManualBookingModal } from "@/components/bookings/ManualBookingModal";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { BookingStatus } from "@/types";

const STATUS_COLORS: Record<BookingStatus, string> = {
  PENDING: "bg-yellow-50 text-yellow-700",
  CONFIRMED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-red-50 text-red-600",
  COMPLETED: "bg-blue-50 text-blue-700",
  NO_SHOW: "bg-slate-100 text-slate-500",
};

export default function BookingsPage() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [showManualModal, setShowManualModal] = useState(false);

  const { data, isLoading } = useListBookingsQuery({
    page,
    limit: 20,
    status: statusFilter || undefined,
  });

  const [updateStatus] = useUpdateBookingStatusMutation();

  async function handleStatusChange(id: string, status: string) {
    await updateStatus({ id, status }).unwrap();
  }

  return (
    <>
      <div className="p-8 max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-slate-900">Bookings</h1>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowManualModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-lg transition-colors"
            >
              <Plus size={16} />
              New Booking
            </button>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="NO_SHOW">No-show</option>
          </select>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {isLoading ? (
            <div className="p-8 text-center text-slate-400">Loading bookings...</div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  {["Customer", "Service", "Staff", "Date & Time", "Amount", "Status", "Actions"].map(
                    (h) => (
                      <th
                        key={h}
                        className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide"
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data?.bookings.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => setSelectedBookingId(b.id)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-sm text-slate-900">{b.customerName}</p>
                      <p className="text-xs text-slate-500">{b.customerEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-700">{b.service?.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{b.staff?.user.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{formatDate(b.startTime)}</td>
                    <td className="px-4 py-3 text-sm font-medium text-slate-900">
                      {formatCurrency(b.totalAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_COLORS[b.status]}`}
                      >
                        {b.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={b.status}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => { e.stopPropagation(); handleStatusChange(b.id, e.target.value); }}
                        className="text-xs border border-slate-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-purple-500"
                      >
                        <option value="CONFIRMED">Confirm</option>
                        <option value="COMPLETED">Complete</option>
                        <option value="NO_SHOW">No-show</option>
                        <option value="CANCELLED">Cancel</option>
                      </select>
                    </td>
                  </tr>
                ))}
                {data?.bookings.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-slate-400">
                      No bookings found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {data && data.meta.totalPages > 1 && (
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-slate-500">
              Showing {(page - 1) * 20 + 1}–{Math.min(page * 20, data.meta.total)} of{" "}
              {data.meta.total}
            </p>
            <div className="flex gap-2">
              <button
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50"
              >
                Previous
              </button>
              <button
                disabled={page === data.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <BookingSlideOver
        bookingId={selectedBookingId}
        onClose={() => setSelectedBookingId(null)}
      />

      <ManualBookingModal
        open={showManualModal}
        onClose={() => setShowManualModal(false)}
        onCreated={() => setShowManualModal(false)}
      />
    </>
  );
}
