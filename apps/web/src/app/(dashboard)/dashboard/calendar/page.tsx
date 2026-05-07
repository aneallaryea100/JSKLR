"use client";

import { useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import { useListBookingsQuery } from "@/store/api/bookingsApi";
import type { Booking } from "@/types";

const STATUS_BG: Record<string, string> = {
  CONFIRMED: "#7c3aed",
  PENDING: "#d97706",
  COMPLETED: "#0284c7",
  CANCELLED: "#9ca3af",
  NO_SHOW: "#6b7280",
};

export default function CalendarPage() {
  const [staffFilter, setStaffFilter] = useState("");
  const { data } = useListBookingsQuery({ limit: 200, ...(staffFilter ? { staffId: staffFilter } : {}) });

  const events = (data?.bookings ?? []).map((b: Booking) => ({
    id: b.id,
    title: `${b.customerName} — ${b.service?.name}`,
    start: b.startTime,
    end: b.endTime,
    backgroundColor: STATUS_BG[b.status] ?? "#7c3aed",
    borderColor: "transparent",
    extendedProps: { booking: b },
  }));

  return (
    <div className="p-6 h-full">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-slate-900">Calendar</h1>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="timeGridWeek"
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: "dayGridMonth,timeGridWeek,timeGridDay",
          }}
          events={events}
          height="auto"
          slotMinTime="07:00:00"
          slotMaxTime="22:00:00"
          eventClick={(info) => {
            const booking = info.event.extendedProps.booking as Booking;
            alert(`${booking.customerName}\n${booking.customerEmail}\n${booking.status}`);
          }}
        />
      </div>
    </div>
  );
}
