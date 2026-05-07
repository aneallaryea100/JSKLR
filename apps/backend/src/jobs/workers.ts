import { Worker } from "bullmq";
import { redis } from "../config/redis";
import { prisma } from "../config/prisma";
import { Resend } from "resend";
import twilio from "twilio";
import { env } from "../config/env";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

const twilioClient =
  env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN
    ? twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN)
    : null;

const connection = redis;

// ── Booking confirmation email ─────────────────────────────────────────────────
export const confirmationWorker = new Worker(
  "booking-confirmation-email",
  async (job) => {
    const { bookingId } = job.data;

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        service: true,
        staff: { include: { user: true } },
        tenant: { include: { settings: true } },
      },
    });

    if (!booking || !resend) return;

    await resend.emails.send({
      from: env.EMAIL_FROM ?? "noreply@platform.com",
      to: booking.customerEmail,
      subject: `Booking Confirmed — ${booking.service.name} at ${booking.tenant.name}`,
      html: `
        <h1>Your booking is confirmed!</h1>
        <p>Hi ${booking.customerName},</p>
        <p>Your booking for <strong>${booking.service.name}</strong> is confirmed.</p>
        <p><strong>Date:</strong> ${new Date(booking.startTime).toLocaleString()}</p>
        <p><strong>Staff:</strong> ${booking.staff.user.name}</p>
        <p><strong>Business:</strong> ${booking.tenant.name}</p>
      `,
    });

    await prisma.notification.create({
      data: {
        tenantId: booking.tenantId,
        bookingId: booking.id,
        channel: "EMAIL",
        type: "BOOKING_CONFIRMATION",
        recipient: booking.customerEmail,
        subject: `Booking Confirmed — ${booking.service.name}`,
        body: `Booking ${bookingId} confirmed`,
        sentAt: new Date(),
      },
    });
  },
  { connection }
);

// ── Cancel unpaid bookings after 15 minutes ────────────────────────────────────
// When scheduled with { bookingId } it targets that one booking.
// Without it, sweeps all stale pending bookings (legacy fallback).
export const cancelUnpaidWorker = new Worker(
  "cancel-unpaid-bookings",
  async (job) => {
    const { bookingId } = job.data ?? {};

    if (bookingId) {
      await prisma.booking.updateMany({
        where: {
          id: bookingId,
          status: "PENDING",
          payments: { none: { status: "SUCCEEDED" } },
        },
        data: { status: "CANCELLED" },
      });
    } else {
      const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
      await prisma.booking.updateMany({
        where: {
          status: "PENDING",
          createdAt: { lte: fifteenMinutesAgo },
          payments: { none: { status: "SUCCEEDED" } },
        },
        data: { status: "CANCELLED" },
      });
    }
  },
  { connection }
);

// ── Booking reminder email (24h before) ───────────────────────────────────────
export const reminderEmailWorker = new Worker(
  "booking-reminder-email",
  async (job) => {
    const { bookingId } = job.data;

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { service: true, tenant: true },
    });

    if (!booking || !resend) return;

    await resend.emails.send({
      from: env.EMAIL_FROM ?? "noreply@platform.com",
      to: booking.customerEmail,
      subject: `Reminder: ${booking.service.name} tomorrow at ${booking.tenant.name}`,
      html: `
        <h1>Reminder: Your booking is tomorrow</h1>
        <p>Hi ${booking.customerName},</p>
        <p>This is a reminder for your <strong>${booking.service.name}</strong> appointment.</p>
        <p><strong>Date:</strong> ${new Date(booking.startTime).toLocaleString()}</p>
      `,
    });
  },
  { connection }
);

// ── SMS reminder (2h before appointment) ─────────────────────────────────────
export const reminderSmsWorker = new Worker(
  "booking-reminder-sms",
  async (job) => {
    const { bookingId } = job.data;

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        service: true,
        tenant: { include: { settings: true } },
      },
    });

    if (!booking || !twilioClient || !env.TWILIO_PHONE_NUMBER) return;

    // Respect tenant SMS notification preference
    if (!booking.tenant.settings?.smsNotifications) return;

    const appointmentTime = new Date(booking.startTime).toLocaleString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });

    const body =
      `Reminder: ${booking.service.name} at ${booking.tenant.name} ` +
      `is in 2 hours (${appointmentTime}). Reply STOP to opt out.`;

    await twilioClient.messages.create({
      from: env.TWILIO_PHONE_NUMBER,
      to: booking.customerPhone,
      body,
    });

    await prisma.notification.create({
      data: {
        tenantId: booking.tenantId,
        bookingId: booking.id,
        channel: "SMS",
        type: "BOOKING_REMINDER",
        recipient: booking.customerPhone,
        subject: `Reminder: ${booking.service.name}`,
        body,
        sentAt: new Date(),
      },
    });
  },
  { connection }
);

// ── Weekly payout report (runs every Monday) ──────────────────────────────────
export const payoutReportWorker = new Worker(
  "stripe-payout-report",
  async () => {
    if (!resend) return;

    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - 7);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(now);
    weekEnd.setHours(23, 59, 59, 999);

    // Process each active tenant that has an admin with an email
    const tenants = await prisma.tenant.findMany({
      where: { isActive: true },
      include: {
        users: {
          where: { role: "ADMIN", isActive: true },
          select: { name: true, email: true },
          take: 1,
        },
        settings: true,
      },
    });

    for (const tenant of tenants) {
      const admin = tenant.users[0];
      if (!admin) continue;

      const [payments, bookings] = await Promise.all([
        prisma.payment.findMany({
          where: {
            tenantId: tenant.id,
            status: "SUCCEEDED",
            createdAt: { gte: weekStart, lte: weekEnd },
          },
          include: { booking: { include: { service: true } } },
          orderBy: { createdAt: "desc" },
        }),
        prisma.booking.count({
          where: {
            tenantId: tenant.id,
            createdAt: { gte: weekStart, lte: weekEnd },
          },
        }),
      ]);

      const currency = tenant.settings?.currency ?? "USD";
      const totalRevenue = payments.reduce((sum, p) => sum + p.amount, 0);

      const paymentRows = payments
        .slice(0, 10)
        .map(
          (p) =>
            `<tr>
              <td style="padding:6px 12px;border-bottom:1px solid #e2e8f0">${new Date(p.createdAt).toLocaleDateString()}</td>
              <td style="padding:6px 12px;border-bottom:1px solid #e2e8f0">${p.booking?.service?.name ?? "—"}</td>
              <td style="padding:6px 12px;border-bottom:1px solid #e2e8f0;text-align:right">${currency} ${p.amount.toFixed(2)}</td>
            </tr>`
        )
        .join("");

      await resend.emails.send({
        from: env.EMAIL_FROM ?? "noreply@platform.com",
        to: admin.email,
        subject: `Weekly Report — ${tenant.name} — ${weekStart.toLocaleDateString()} to ${now.toLocaleDateString()}`,
        html: `
          <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
            <h2 style="color:#7c3aed">Weekly Payout Report</h2>
            <p>Hi ${admin.name},</p>
            <p>Here's your summary for <strong>${tenant.name}</strong> this week.</p>

            <table style="width:100%;border-collapse:collapse;margin:16px 0;background:#f8fafc;border-radius:8px;overflow:hidden">
              <tr>
                <td style="padding:16px;text-align:center">
                  <div style="font-size:24px;font-weight:bold;color:#7c3aed">${currency} ${totalRevenue.toFixed(2)}</div>
                  <div style="color:#64748b;font-size:12px;margin-top:4px">Total Revenue</div>
                </td>
                <td style="padding:16px;text-align:center;border-left:1px solid #e2e8f0">
                  <div style="font-size:24px;font-weight:bold;color:#0f172a">${payments.length}</div>
                  <div style="color:#64748b;font-size:12px;margin-top:4px">Payments</div>
                </td>
                <td style="padding:16px;text-align:center;border-left:1px solid #e2e8f0">
                  <div style="font-size:24px;font-weight:bold;color:#0f172a">${bookings}</div>
                  <div style="color:#64748b;font-size:12px;margin-top:4px">New Bookings</div>
                </td>
              </tr>
            </table>

            ${
              payments.length > 0
                ? `<h3 style="color:#0f172a">Recent Payments</h3>
                   <table style="width:100%;border-collapse:collapse">
                     <thead>
                       <tr style="background:#f1f5f9">
                         <th style="padding:8px 12px;text-align:left;font-size:12px;color:#64748b">Date</th>
                         <th style="padding:8px 12px;text-align:left;font-size:12px;color:#64748b">Service</th>
                         <th style="padding:8px 12px;text-align:right;font-size:12px;color:#64748b">Amount</th>
                       </tr>
                     </thead>
                     <tbody>${paymentRows}</tbody>
                   </table>`
                : "<p style='color:#64748b'>No payments this week.</p>"
            }

            <p style="color:#94a3b8;font-size:12px;margin-top:24px">
              JSKLR — Booking Platform<br>
              You are receiving this because you are an admin on ${tenant.name}.
            </p>
          </div>
        `,
      });
    }
  },
  { connection }
);

for (const w of [confirmationWorker, cancelUnpaidWorker, reminderEmailWorker, reminderSmsWorker, payoutReportWorker]) {
  w.on("failed", (job, err) => {
    console.error(`[BullMQ] Job ${job?.id} on queue "${job?.queueName}" failed:`, err.message);
  });
}
