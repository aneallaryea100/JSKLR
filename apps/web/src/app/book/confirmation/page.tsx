"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, XCircle, Calendar, Clock, Mail } from "lucide-react";

function ConfirmationContent() {
  const params = useSearchParams();

  const redirectStatus = params.get("redirect_status");
  const serviceName = params.get("service");
  const slotStart = params.get("time");
  const customerEmail = params.get("email");

  // Stripe passes redirect_status=succeeded|failed|canceled on redirect
  const isSuccess = !redirectStatus || redirectStatus === "succeeded";

  const formattedDate = slotStart
    ? new Date(slotStart).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  const formattedTime = slotStart
    ? new Date(slotStart).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

  if (!isSuccess) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md text-center">
          <XCircle className="mx-auto text-red-500 mb-4" size={64} />
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Payment unsuccessful</h1>
          <p className="text-slate-500 mb-6">
            Your payment was not completed. Your booking has not been confirmed.
          </p>
          <div className="space-y-3">
            <Link
              href="/book"
              className="block w-full bg-purple-600 hover:bg-purple-500 text-white font-medium py-3 rounded-lg text-center transition-colors"
            >
              Try again
            </Link>
            <Link
              href="/"
              className="block w-full text-slate-500 hover:text-slate-700 py-2 text-sm transition-colors"
            >
              Return to home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md">
        {/* Success icon */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-emerald-100 mb-4">
            <CheckCircle2 className="text-emerald-500" size={44} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Booking confirmed!</h1>
          <p className="text-slate-500">
            Your appointment has been reserved and payment received.
          </p>
        </div>

        {/* Booking details card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-6">
          <div className="bg-purple-600 px-6 py-4">
            <p className="text-white font-semibold text-lg">{serviceName ?? "Appointment"}</p>
          </div>

          <div className="px-6 py-5 space-y-4">
            {formattedDate && (
              <div className="flex items-center gap-3 text-slate-700">
                <Calendar size={18} className="text-purple-500 shrink-0" />
                <span>{formattedDate}</span>
              </div>
            )}
            {formattedTime && (
              <div className="flex items-center gap-3 text-slate-700">
                <Clock size={18} className="text-purple-500 shrink-0" />
                <span>{formattedTime}</span>
              </div>
            )}
            {customerEmail && (
              <div className="flex items-center gap-3 text-slate-700">
                <Mail size={18} className="text-purple-500 shrink-0" />
                <span className="text-sm">{customerEmail}</span>
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 px-6 py-4 bg-slate-50">
            <p className="text-sm text-slate-500">
              A confirmation email with full details has been sent to your inbox.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-3 text-center">
          <Link
            href="/book"
            className="block w-full bg-purple-600 hover:bg-purple-500 text-white font-medium py-3 rounded-lg text-center transition-colors"
          >
            Book another appointment
          </Link>
          <Link
            href="/"
            className="block text-sm text-slate-400 hover:text-slate-600 transition-colors py-1"
          >
            Return to home
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ConfirmationPage() {
  return (
    <Suspense>
      <ConfirmationContent />
    </Suspense>
  );
}
