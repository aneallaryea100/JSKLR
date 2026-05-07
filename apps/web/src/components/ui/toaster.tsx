"use client";

import { useAppSelector, useAppDispatch } from "@/hooks/useAppDispatch";
import { removeNotification } from "@/store/slices/uiSlice";
import { useEffect } from "react";
import { X, CheckCircle2, AlertCircle, Info, AlertTriangle } from "lucide-react";

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
  warning: AlertTriangle,
};

const COLORS = {
  success: "bg-emerald-50 border-emerald-200 text-emerald-800",
  error: "bg-red-50 border-red-200 text-red-800",
  info: "bg-blue-50 border-blue-200 text-blue-800",
  warning: "bg-amber-50 border-amber-200 text-amber-800",
};

function Toast({ id, type, message }: { id: string; type: keyof typeof ICONS; message: string }) {
  const dispatch = useAppDispatch();
  const Icon = ICONS[type];

  useEffect(() => {
    const t = setTimeout(() => dispatch(removeNotification(id)), 4000);
    return () => clearTimeout(t);
  }, [id, dispatch]);

  return (
    <div className={`flex items-start gap-3 border rounded-xl px-4 py-3 shadow-md ${COLORS[type]}`}>
      <Icon size={18} className="mt-0.5 shrink-0" />
      <p className="text-sm font-medium flex-1">{message}</p>
      <button onClick={() => dispatch(removeNotification(id))} className="shrink-0 opacity-60 hover:opacity-100">
        <X size={14} />
      </button>
    </div>
  );
}

export function Toaster() {
  const notifications = useAppSelector((s) => s.ui.notifications);
  if (!notifications.length) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-sm w-full">
      {notifications.map((n) => (
        <Toast key={n.id} id={n.id} type={n.type} message={n.message} />
      ))}
    </div>
  );
}
