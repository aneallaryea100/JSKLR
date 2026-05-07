"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useListServicesQuery,
  useCreateServiceMutation,
  useUpdateServiceMutation,
  useDeleteServiceMutation,
} from "@/store/api/servicesApi";
import { useListStaffQuery } from "@/store/api/staffApi";
import { formatCurrency, formatDuration } from "@/lib/utils";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import type { Service } from "@/types";

const schema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  duration: z.coerce.number().int().min(5).max(480),
  price: z.coerce.number().min(0),
  depositAmount: z.coerce.number().min(0).optional().nullable(),
  staffIds: z.array(z.string()).optional(),
});

type FormData = z.infer<typeof schema>;

function ServiceModal({
  service,
  onClose,
}: {
  service?: Service | null;
  onClose: () => void;
}) {
  const { data: staffData } = useListStaffQuery();
  const [createService, { isLoading: creating }] = useCreateServiceMutation();
  const [updateService, { isLoading: updating }] = useUpdateServiceMutation();

  const { register, handleSubmit, formState: { errors }, setValue, watch } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: service
      ? {
          name: service.name,
          description: service.description ?? "",
          duration: service.duration,
          price: service.price,
          depositAmount: service.depositAmount,
          staffIds: service.staffServices?.map((ss) => ss.staffId) ?? [],
        }
      : { staffIds: [] },
  });

  const selectedStaffIds = watch("staffIds") ?? [];

  function toggleStaff(id: string) {
    const current = selectedStaffIds;
    if (current.includes(id)) {
      setValue("staffIds", current.filter((s) => s !== id));
    } else {
      setValue("staffIds", [...current, id]);
    }
  }

  async function onSubmit(data: FormData) {
    if (service) {
      await updateService({ id: service.id, ...data }).unwrap();
    } else {
      await createService(data).unwrap();
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="font-semibold text-lg">{service ? "Edit Service" : "New Service"}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X size={20} />
          </button>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
            <input
              {...register("name")}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="Haircut"
            />
            {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea
              {...register("description")}
              rows={2}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Duration (min)</label>
              <input
                {...register("duration")}
                type="number"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              {errors.duration && <p className="text-red-500 text-xs mt-1">{errors.duration.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Price ($)</label>
              <input
                {...register("price")}
                type="number"
                step="0.01"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              {errors.price && <p className="text-red-500 text-xs mt-1">{errors.price.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Deposit ($)</label>
              <input
                {...register("depositAmount")}
                type="number"
                step="0.01"
                placeholder="0"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
          </div>

          {staffData?.staff.length ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Assign staff</label>
              <div className="flex flex-wrap gap-2">
                {staffData.staff.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleStaff(s.id)}
                    className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                      selectedStaffIds.includes(s.id)
                        ? "bg-purple-600 text-white border-purple-600"
                        : "border-slate-300 text-slate-600 hover:border-purple-400"
                    }`}
                  >
                    {s.user.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 border border-slate-300 rounded-lg py-2.5 text-sm font-medium hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || updating}
              className="flex-1 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg py-2.5 text-sm font-medium"
            >
              {creating || updating ? "Saving..." : service ? "Save changes" : "Create service"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ServicesPage() {
  const { data, isLoading } = useListServicesQuery();
  const [deleteService] = useDeleteServiceMutation();
  const [modalService, setModalService] = useState<Service | null | undefined>(undefined);

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Services</h1>
        <button
          onClick={() => setModalService(null)}
          className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-lg text-sm font-medium"
        >
          <Plus size={16} /> Add Service
        </button>
      </div>

      {isLoading ? (
        <div className="text-slate-400 text-center py-12">Loading...</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data?.services.map((service) => (
            <div
              key={service.id}
              className="bg-white rounded-xl border border-slate-200 p-5 hover:shadow-sm transition-shadow"
            >
              <div className="flex items-start justify-between mb-3">
                <h3 className="font-semibold text-slate-900">{service.name}</h3>
                <div className="flex gap-1">
                  <button
                    onClick={() => setModalService(service)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={() => deleteService(service.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              {service.description && (
                <p className="text-sm text-slate-500 mb-3 line-clamp-2">{service.description}</p>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">{formatDuration(service.duration)}</span>
                <span className="font-semibold text-slate-900">{formatCurrency(service.price)}</span>
              </div>
              {service.depositAmount && (
                <p className="text-xs text-slate-400 mt-1">
                  Deposit: {formatCurrency(service.depositAmount)}
                </p>
              )}
            </div>
          ))}
          {data?.services.length === 0 && (
            <div className="col-span-3 text-center py-16 text-slate-400">
              <p>No services yet. Create your first service to start accepting bookings.</p>
            </div>
          )}
        </div>
      )}

      {modalService !== undefined && (
        <ServiceModal service={modalService} onClose={() => setModalService(undefined)} />
      )}
    </div>
  );
}
