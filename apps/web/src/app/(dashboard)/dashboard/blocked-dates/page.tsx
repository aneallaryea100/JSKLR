"use client";

import { useState } from "react";
import { DayPicker } from "react-day-picker";
import { useSelector } from "react-redux";
import type { RootState } from "@/store";
import {
  useListBlockedDatesQuery,
  useCreateBlockedDateMutation,
  useDeleteBlockedDateMutation,
} from "@/store/api/blockedDatesApi";
import { useListStaffQuery } from "@/store/api/staffApi";
import "react-day-picker/dist/style.css";

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default function BlockedDatesPage() {
  const user = useSelector((s: RootState) => s.auth.user);

  // Form state
  const [selectedStart, setSelectedStart] = useState<Date | undefined>();
  const [selectedEnd, setSelectedEnd] = useState<Date | undefined>();
  const [staffId, setStaffId] = useState<string>("");
  const [reason, setReason] = useState("");
  const [rangeMode, setRangeMode] = useState(false);
  const [formError, setFormError] = useState("");

  // Queries & mutations
  const { data, isLoading } = useListBlockedDatesQuery({});
  const { data: staffData } = useListStaffQuery();
  const [createBlocked, { isLoading: isCreating }] = useCreateBlockedDateMutation();
  const [deleteBlocked] = useDeleteBlockedDateMutation();

  const blockedDates = data?.blockedDates ?? [];
  const staff = staffData?.staff ?? [];

  // Derive Date objects for calendar highlighting
  const blockedDateObjs = blockedDates.map((b) => new Date(b.date));

  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";

  async function handleAdd() {
    if (!selectedStart) { setFormError("Select a date first."); return; }
    if (rangeMode && selectedEnd && selectedEnd < selectedStart) {
      setFormError("End date must be on or after start date.");
      return;
    }
    setFormError("");
    try {
      await createBlocked({
        date: isoDate(selectedStart),
        endDate: rangeMode && selectedEnd ? isoDate(selectedEnd) : undefined,
        staffId: staffId || null,
        reason: reason.trim() || null,
      }).unwrap();
      setSelectedStart(undefined);
      setSelectedEnd(undefined);
      setReason("");
    } catch {
      setFormError("Failed to save. Please try again.");
    }
  }

  async function handleDelete(id: string) {
    await deleteBlocked(id).catch(() => {});
  }

  // Group upcoming vs past
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcoming = blockedDates.filter((b) => new Date(b.date) >= today);
  const past = blockedDates.filter((b) => new Date(b.date) < today);

  function staffName(staffId: string | null) {
    if (!staffId) return "All staff";
    return staff.find((s) => s.id === staffId)?.user.name ?? "Unknown";
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Blocked Dates</h1>
        <p className="text-slate-500 text-sm mt-1">
          Block off days when bookings should not be accepted — holidays, maintenance, vacations.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Calendar + Form */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h2 className="font-semibold text-slate-900">
            {rangeMode ? "Select date range" : "Select a date"}
          </h2>

          {/* Calendar */}
          <div className="flex justify-center">
            {rangeMode ? (
              <DayPicker
                mode="range"
                selected={{ from: selectedStart, to: selectedEnd }}
                onSelect={(range) => {
                  setSelectedStart(range?.from);
                  setSelectedEnd(range?.to);
                }}
                modifiers={{ blocked: blockedDateObjs }}
                modifiersStyles={{ blocked: { backgroundColor: "#fee2e2", color: "#dc2626", borderRadius: "50%" } }}
              />
            ) : (
              <DayPicker
                mode="single"
                selected={selectedStart}
                onSelect={setSelectedStart}
                modifiers={{ blocked: blockedDateObjs }}
                modifiersStyles={{ blocked: { backgroundColor: "#fee2e2", color: "#dc2626", borderRadius: "50%" } }}
              />
            )}
          </div>

          {isAdmin && (
            <div className="space-y-3 border-t border-slate-100 pt-4">
              {/* Range toggle */}
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rangeMode}
                  onChange={(e) => {
                    setRangeMode(e.target.checked);
                    setSelectedEnd(undefined);
                  }}
                  className="rounded border-slate-300"
                />
                Block a date range
              </label>

              {/* Staff selector */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Applies to
                </label>
                <select
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="">All staff</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.user.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Reason */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Reason <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Public holiday, Staff vacation…"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              {formError && <p className="text-red-500 text-sm">{formError}</p>}

              <button
                type="button"
                onClick={handleAdd}
                disabled={isCreating || !selectedStart}
                className="w-full bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-sm font-medium py-2.5 rounded-lg transition-colors"
              >
                {isCreating
                  ? "Saving…"
                  : rangeMode && selectedStart && selectedEnd
                  ? `Block ${Math.round((selectedEnd.getTime() - selectedStart.getTime()) / 86400000) + 1} days`
                  : "Block this date"}
              </button>
            </div>
          )}
        </div>

        {/* Blocked dates list */}
        <div className="space-y-4">
          {/* Upcoming */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="font-semibold text-slate-900 mb-3">
              Upcoming blocked dates
              {upcoming.length > 0 && (
                <span className="ml-2 text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full font-medium">
                  {upcoming.length}
                </span>
              )}
            </h2>

            {isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : upcoming.length === 0 ? (
              <p className="text-slate-400 text-sm py-4 text-center">
                No upcoming blocked dates
              </p>
            ) : (
              <div className="space-y-2">
                {upcoming.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-red-50/50 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">
                        {new Date(b.date).toLocaleDateString("en-US", {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          timeZone: "UTC",
                        })}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {staffName(b.staffId)}
                        {b.reason ? ` — ${b.reason}` : ""}
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDelete(b.id)}
                        className="text-slate-400 hover:text-red-500 transition-colors text-lg leading-none flex-shrink-0"
                        title="Remove"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Past (collapsed) */}
          {past.length > 0 && (
            <details className="bg-white rounded-xl border border-slate-200 p-5">
              <summary className="font-semibold text-slate-500 text-sm cursor-pointer select-none">
                Past blocked dates ({past.length})
              </summary>
              <div className="space-y-2 mt-3">
                {past.slice(-10).reverse().map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-4 py-3 opacity-60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-700">
                        {new Date(b.date).toLocaleDateString("en-US", {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          timeZone: "UTC",
                        })}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {staffName(b.staffId)}
                        {b.reason ? ` — ${b.reason}` : ""}
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDelete(b.id)}
                        className="text-slate-300 hover:text-red-400 transition-colors text-lg leading-none flex-shrink-0"
                        title="Remove"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
