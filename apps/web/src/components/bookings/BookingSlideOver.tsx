"use client";

import { useEffect, useRef } from "react";
import {
  X,
  User,
  Mail,
  Phone,
  Calendar,
  Clock,
  Scissors,
  CreditCard,
  FileText,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from "lucide-react";
import { useGetBookingQuery, useUpdateBookingStatusMutation } from "@/store/api/bookingsApi";
import { formatCurrency, formatDate, formatDuration } from "@/lib/utils";
import type { BookingStatus, PaymentStatus } from "@/types";

const STATUS_COLORS: Record<BookingStatus, string> = {
  PENDING: "bg-yellow-50 text-yellow-700 ring-yellow-200",
  CONFIRMED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  CANCELLED: "bg-red-50 text-red-600 ring-red-200",
  COMPLETED: "bg-blue-50 text-blue-700 ring-blue-200",
  NO_SHOW: "bg-slate-100 text-slate-500 ring-slate-200",
};

const PAYMENT_STATUS_ICON: Record<PaymentStatus, React.ReactNode> = {
  SUCCEEDED: <CheckCircle2 size={14} className="text-emerald-500" />,
  PENDING: <AlertCircle size={14} className="text-yellow-500" />,
  FAILED: <XCircle size={14} className="text-red-500" />,
  REFUNDED: <XCircle size={14} className="text-slate-400" />,
  PARTIALLY_REFUNDED: <XCircle size={14} className="text-slate-400" />,
};

interface Props {
  bookingId: string | null;
  onClose: () => void;
}

export function BookingSlideOver({ bookingId, onClose }: Props) {
  const isOpen = !!bookingId;
  const panelRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useGetBookingQuery(bookingId!, { skip: !bookingId });
  const [updateStatus, { isLoading: isUpdating }] = useUpdateBookingStatusMutation();

  // Close on Escape
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (isOpen) document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  // Prevent body scroll while open
  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  async function handleStatusChange(status: string) {
    if (!bookingId) return;
    await updateStatus({ id: bookingId, status }).unwrap();
  }

  const booking = data?.booking;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-slate-900/40 transition-opacity duration-300 ${
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        ref={panelRef}
        className={`fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white shadow-2xl flex flex-col transform transition-transform duration-300 ease-in-out ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">Booking Details</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {isLoading || !booking ? (
            <div className="flex items-center justify-center h-48 text-slate-400 text-sm">
              {isLoading ? "Loading…" : "No booking selected"}
            </div>
          ) : (
            <div className="px-6 py-5 space-y-6">
              {/* Status + change */}
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center text-xs font-semibold px-3 py-1 rounded-full ring-1 ring-inset ${STATUS_COLORS[booking.status]}`}
                >
                  {booking.status}
                </span>
                <select
                  value={booking.status}
                  disabled={isUpdating}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50"
                >
                  <option value="CONFIRMED">Mark Confirmed</option>
                  <option value="COMPLETED">Mark Completed</option>
                  <option value="NO_SHOW">Mark No-show</option>
                  <option value="CANCELLED">Cancel</option>
                </select>
              </div>

              {/* Service */}
              <Section icon={<Scissors size={16} className="text-purple-500" />} title="Service">
                <p className="font-medium text-slate-900">{booking.service?.name}</p>
                <div className="flex gap-4 mt-1 text-sm text-slate-500">
                  {booking.service?.duration && (
                    <span>{formatDuration(booking.service.duration)}</span>
                  )}
                  <span>{formatCurrency(booking.totalAmount)}</span>
                  {booking.depositAmount > 0 && (
                    <span className="text-purple-600">
                      Deposit: {formatCurrency(booking.depositAmount)}
                    </span>
                  )}
                </div>
              </Section>

              {/* Date & Time */}
              <Section icon={<Calendar size={16} className="text-purple-500" />} title="Date & Time">
                <p className="text-slate-900">{formatDate(booking.startTime)}</p>
                <div className="flex items-center gap-1.5 mt-1 text-sm text-slate-500">
                  <Clock size={13} />
                  <span>
                    {new Date(booking.startTime).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}{" "}
                    –{" "}
                    {new Date(booking.endTime).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </Section>

              {/* Staff */}
              <Section icon={<User size={16} className="text-purple-500" />} title="Staff">
                <p className="text-slate-900">{booking.staff?.user.name}</p>
              </Section>

              {/* Customer */}
              <Section icon={<User size={16} className="text-purple-500" />} title="Customer">
                <p className="font-medium text-slate-900">{booking.customerName}</p>
                <div className="mt-2 space-y-1.5">
                  <DetailRow icon={<Mail size={13} />} value={booking.customerEmail} />
                  <DetailRow icon={<Phone size={13} />} value={booking.customerPhone} />
                </div>
              </Section>

              {/* Notes */}
              {booking.notes && (
                <Section icon={<FileText size={16} className="text-purple-500" />} title="Notes">
                  <p className="text-sm text-slate-700 whitespace-pre-line">{booking.notes}</p>
                </Section>
              )}

              {/* Payments */}
              {booking.payments && booking.payments.length > 0 && (
                <Section icon={<CreditCard size={16} className="text-purple-500" />} title="Payments">
                  <div className="space-y-2">
                    {booking.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between py-2 px-3 bg-slate-50 rounded-lg text-sm"
                      >
                        <div className="flex items-center gap-2">
                          {PAYMENT_STATUS_ICON[p.status]}
                          <span className="text-slate-600">
                            {p.isDeposit ? "Deposit" : "Full payment"}
                          </span>
                        </div>
                        <div className="text-right">
                          <p className="font-medium text-slate-900">
                            {formatCurrency(p.amount, p.currency.toUpperCase())}
                          </p>
                          <p className="text-xs text-slate-400">
                            {new Date(p.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {/* Booking ID */}
              <p className="text-xs text-slate-300 font-mono break-all">ID: {booking.id}</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function DetailRow({ icon, value }: { icon: React.ReactNode; value: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-600">
      <span className="text-slate-400">{icon}</span>
      {value}
    </div>
  );
}
