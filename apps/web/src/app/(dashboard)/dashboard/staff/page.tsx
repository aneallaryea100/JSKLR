"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useListStaffQuery,
  useCreateStaffMutation,
  useUpdateStaffMutation,
  useUpdateStaffAvailabilityMutation,
} from "@/store/api/staffApi";
import { useListServicesQuery } from "@/store/api/servicesApi";
import { Plus, X, Clock } from "lucide-react";
import type { Staff } from "@/types";

const DAY_LABELS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];

const createSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
  bio: z.string().optional(),
  serviceIds: z.array(z.string()).optional(),
});
type CreateFormData = z.infer<typeof createSchema>;

function StaffModal({ onClose }: { onClose: () => void }) {
  const { data: servicesData } = useListServicesQuery();
  const [createStaff, { isLoading }] = useCreateStaffMutation();
  const { register, handleSubmit, formState: { errors }, setValue, watch } = useForm<CreateFormData>({
    resolver: zodResolver(createSchema),
    defaultValues: { serviceIds: [] },
  });
  const selectedIds = watch("serviceIds") ?? [];

  function toggleService(id: string) {
    if (selectedIds.includes(id)) {
      setValue("serviceIds", selectedIds.filter((s) => s !== id));
    } else {
      setValue("serviceIds", [...selectedIds, id]);
    }
  }

  async function onSubmit(data: CreateFormData) {
    await createStaff(data).unwrap();
    onClose();
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="font-semibold text-lg">Add Staff Member</h2>
          <button onClick={onClose}><X size={20} className="text-slate-400" /></button>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
              <input {...register("name")} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500" />
              {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input {...register("email")} type="email" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500" />
              {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <input {...register("password")} type="password" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Bio (optional)</label>
            <textarea {...register("bio")} rows={2} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500" />
          </div>
          {servicesData?.services.length ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Services offered</label>
              <div className="flex flex-wrap gap-2">
                {servicesData.services.map((s) => (
                  <button key={s.id} type="button" onClick={() => toggleService(s.id)}
                    className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${selectedIds.includes(s.id) ? "bg-purple-600 text-white border-purple-600" : "border-slate-300 text-slate-600"}`}>
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2.5 text-sm hover:bg-slate-50">Cancel</button>
            <button type="submit" disabled={isLoading} className="flex-1 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg py-2.5 text-sm font-medium">
              {isLoading ? "Adding..." : "Add staff member"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AvailabilityModal({ staff, onClose }: { staff: Staff; onClose: () => void }) {
  const [updateAvailability, { isLoading }] = useUpdateStaffAvailabilityMutation();
  const [schedule, setSchedule] = useState<Record<string, { active: boolean; start: string; end: string }>>(
    Object.fromEntries(
      DAY_LABELS.map((day) => {
        const existing = staff.availability?.find((a) => a.dayOfWeek === day);
        return [day, { active: !!existing, start: existing?.startTime ?? "09:00", end: existing?.endTime ?? "17:00" }];
      })
    )
  );

  async function handleSave() {
    const availability = Object.entries(schedule)
      .filter(([, v]) => v.active)
      .map(([day, v]) => ({ dayOfWeek: day, startTime: v.start, endTime: v.end, isActive: true }));
    await updateAvailability({ id: staff.id, availability }).unwrap();
    onClose();
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="font-semibold text-lg">Set Availability — {staff.user.name}</h2>
          <button onClick={onClose}><X size={20} className="text-slate-400" /></button>
        </div>
        <div className="p-6 space-y-3">
          {DAY_LABELS.map((day) => (
            <div key={day} className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={schedule[day].active}
                onChange={(e) => setSchedule((s) => ({ ...s, [day]: { ...s[day], active: e.target.checked } }))}
                className="rounded"
              />
              <span className="w-24 text-sm font-medium text-slate-700">{day.slice(0, 3)}</span>
              {schedule[day].active ? (
                <>
                  <input type="time" value={schedule[day].start}
                    onChange={(e) => setSchedule((s) => ({ ...s, [day]: { ...s[day], start: e.target.value } }))}
                    className="border border-slate-300 rounded px-2 py-1 text-sm" />
                  <span className="text-slate-400 text-sm">to</span>
                  <input type="time" value={schedule[day].end}
                    onChange={(e) => setSchedule((s) => ({ ...s, [day]: { ...s[day], end: e.target.value } }))}
                    className="border border-slate-300 rounded px-2 py-1 text-sm" />
                </>
              ) : (
                <span className="text-sm text-slate-400">Off</span>
              )}
            </div>
          ))}
          <div className="flex gap-3 pt-4">
            <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2.5 text-sm hover:bg-slate-50">Cancel</button>
            <button onClick={handleSave} disabled={isLoading} className="flex-1 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg py-2.5 text-sm font-medium">
              {isLoading ? "Saving..." : "Save schedule"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StaffPage() {
  const { data, isLoading } = useListStaffQuery();
  const [showAdd, setShowAdd] = useState(false);
  const [editAvail, setEditAvail] = useState<Staff | null>(null);

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Staff</h1>
        <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-lg text-sm font-medium">
          <Plus size={16} /> Add Staff
        </button>
      </div>

      {isLoading ? (
        <div className="text-slate-400 text-center py-12">Loading...</div>
      ) : (
        <div className="space-y-3">
          {data?.staff.map((member) => (
            <div key={member.id} className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center font-semibold text-purple-600">
                  {member.user.name[0].toUpperCase()}
                </div>
                <div>
                  <p className="font-medium text-slate-900">{member.user.name}</p>
                  <p className="text-sm text-slate-500">{member.user.email}</p>
                  {member.staffServices?.length ? (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {member.staffServices.map((ss) => (
                        <span key={ss.id} className="text-xs bg-purple-50 text-purple-600 px-2 py-0.5 rounded-full">
                          {ss.service?.name}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
              <button onClick={() => setEditAvail(member)} className="inline-flex items-center gap-1.5 text-sm text-slate-600 border border-slate-200 hover:border-purple-300 px-3 py-1.5 rounded-lg">
                <Clock size={14} /> Schedule
              </button>
            </div>
          ))}
          {data?.staff.length === 0 && (
            <div className="text-center py-16 text-slate-400">No staff yet. Add your first team member.</div>
          )}
        </div>
      )}

      {showAdd && <StaffModal onClose={() => setShowAdd(false)} />}
      {editAvail && <AvailabilityModal staff={editAvail} onClose={() => setEditAvail(null)} />}
    </div>
  );
}
