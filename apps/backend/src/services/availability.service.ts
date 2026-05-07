import { prisma } from "../config/prisma";

const DAY_MAP: Record<string, string> = {
  "0": "SUNDAY",
  "1": "MONDAY",
  "2": "TUESDAY",
  "3": "WEDNESDAY",
  "4": "THURSDAY",
  "5": "FRIDAY",
  "6": "SATURDAY",
};

export interface TimeSlot {
  start: string;
  end: string;
  staffId: string;
  staffName: string;
  available: boolean;
}

export async function getAvailableSlots(params: {
  tenantId: string;
  serviceId: string;
  date: string;
  staffId?: string;
}): Promise<TimeSlot[]> {
  const { tenantId, serviceId, date, staffId } = params;

  const service = await prisma.service.findFirst({
    where: { id: serviceId, tenantId, isActive: true },
  });

  if (!service) throw Object.assign(new Error("Service not found"), { statusCode: 404 });

  const requestedDate = new Date(date);
  const dayOfWeek = DAY_MAP[requestedDate.getDay().toString()];

  const staffQuery = await prisma.staff.findMany({
    where: {
      tenantId,
      isActive: true,
      ...(staffId ? { id: staffId } : {}),
      staffServices: { some: { serviceId } },
      availability: { some: { dayOfWeek: dayOfWeek as any, isActive: true } },
    },
    include: {
      user: { select: { name: true } },
      availability: { where: { dayOfWeek: dayOfWeek as any, isActive: true } },
    },
  });

  // Check blocked dates for the tenant/staff on this date
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  const blockedDates = await prisma.blockedDate.findMany({
    where: {
      tenantId,
      date: { gte: startOfDay, lte: endOfDay },
      OR: [{ staffId: null }, { staffId: staffId }],
    },
  });

  if (blockedDates.length > 0) return [];

  // Get existing bookings for this date/service/staff
  const existingBookings = await prisma.booking.findMany({
    where: {
      tenantId,
      startTime: { gte: startOfDay, lte: endOfDay },
      status: { notIn: ["CANCELLED"] },
      ...(staffId ? { staffId } : {}),
    },
  });

  const settings = await prisma.tenantSettings.findUnique({ where: { tenantId } });
  const bufferMinutes = settings?.bufferTime ?? 0;
  const slots: TimeSlot[] = [];

  for (const staff of staffQuery) {
    for (const avail of staff.availability) {
      const [startHour, startMin] = avail.startTime.split(":").map(Number);
      const [endHour, endMin] = avail.endTime.split(":").map(Number);

      let current = new Date(requestedDate);
      current.setHours(startHour, startMin, 0, 0);

      const availEnd = new Date(requestedDate);
      availEnd.setHours(endHour, endMin, 0, 0);

      while (true) {
        const slotEnd = new Date(current.getTime() + (service.duration + bufferMinutes) * 60000);
        if (slotEnd > availEnd) break;

        const isBooked = existingBookings.some((b) => {
          const bStart = new Date(b.startTime);
          const bEnd = new Date(b.endTime);
          return b.staffId === staff.id && current < bEnd && slotEnd > bStart;
        });

        const isPast = current < new Date();

        slots.push({
          start: current.toISOString(),
          end: new Date(current.getTime() + service.duration * 60000).toISOString(),
          staffId: staff.id,
          staffName: staff.user.name,
          available: !isBooked && !isPast,
        });

        current = new Date(current.getTime() + service.duration * 60000);
      }
    }
  }

  return slots;
}
