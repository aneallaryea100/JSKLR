import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { stripe } from "../../config/stripe";
import { getAvailableSlots } from "../../services/availability.service";
import { scheduleNewBookingJobs, scheduleConfirmedBookingJobs } from "../../services/scheduling.service";
import type { JwtPayload } from "../../types";

const createBookingSchema = z.object({
  serviceId: z.string().min(1),
  staffId: z.string().min(1),
  startTime: z.string().datetime(),
  customerName: z.string().min(2).max(100),
  customerEmail: z.string().email(),
  customerPhone: z.string().min(7).max(20),
  notes: z.string().max(1000).optional(),
  payDeposit: z.boolean().default(false),
});

const bookingStatusSchema = z.object({
  status: z.enum(["CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW"]),
});

const listBookingsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  status: z.enum(["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW"]).optional(),
  staffId: z.string().optional(),
  serviceId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export default async function bookingRoutes(fastify: FastifyInstance) {
  // GET /api/bookings
  fastify.get("/", { preHandler: fastify.authenticate }, async (req, reply) => {
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const query = listBookingsQuerySchema.safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: "Validation error", issues: query.error.flatten() });
    }

    const { page, limit, status, staffId, serviceId, from, to } = query.data;

    const where: any = { tenantId };
    if (status) where.status = status;
    if (staffId) where.staffId = staffId;
    if (serviceId) where.serviceId = serviceId;
    if (user.role === "STAFF") {
      const staffProfile = await prisma.staff.findFirst({ where: { userId: user.sub, tenantId } });
      if (staffProfile) where.staffId = staffProfile.id;
    }
    if (from || to) {
      where.startTime = {};
      if (from) where.startTime.gte = new Date(from);
      if (to) where.startTime.lte = new Date(to);
    }

    const [total, bookings] = await Promise.all([
      prisma.booking.count({ where }),
      prisma.booking.findMany({
        where,
        include: {
          service: true,
          staff: { include: { user: { select: { name: true } } } },
          payments: true,
        },
        orderBy: { startTime: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return reply.send({
      bookings,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  });

  // POST /api/bookings
  fastify.post("/", async (req, reply) => {
    const tenantId = req.tenant?.id ?? (req.user as JwtPayload | undefined)?.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const body = createBookingSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
    }

    const { serviceId, staffId, startTime, customerName, customerEmail, customerPhone, notes, payDeposit } = body.data;

    // Re-validate slot availability (never trust the frontend)
    const date = startTime.split("T")[0];
    const slots = await getAvailableSlots({ tenantId, serviceId, staffId, date });
    const slot = slots.find((s) => s.start === startTime && s.staffId === staffId && s.available);

    if (!slot) {
      return reply.status(409).send({ error: "Selected time slot is no longer available" });
    }

    const service = await prisma.service.findFirst({ where: { id: serviceId, tenantId } });
    if (!service) return reply.status(404).send({ error: "Service not found" });

    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, include: { settings: true } });
    if (!tenant) return reply.status(404).send({ error: "Tenant not found" });

    const totalAmount = service.price;
    let depositAmount = 0;

    if (payDeposit && tenant.settings) {
      if (service.depositAmount !== null && service.depositAmount !== undefined) {
        depositAmount = service.depositAmount;
      } else if (tenant.settings.depositPercentage > 0) {
        depositAmount = (totalAmount * tenant.settings.depositPercentage) / 100;
      }
    }

    const chargeAmount = payDeposit ? depositAmount : totalAmount;
    const endTime = new Date(new Date(startTime).getTime() + service.duration * 60000);

    // Check if authenticated customer
    const customerId = (req.user as JwtPayload | undefined)?.sub ?? null;

    const booking = await prisma.booking.create({
      data: {
        tenantId,
        serviceId,
        staffId,
        customerId,
        customerName,
        customerEmail,
        customerPhone,
        notes,
        startTime: new Date(startTime),
        endTime,
        totalAmount,
        depositAmount,
        status: "PENDING",
      },
    });

    // Create Stripe Payment Intent on connected account
    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount: Math.round(chargeAmount * 100),
        currency: tenant.settings?.currency?.toLowerCase() ?? "usd",
        metadata: { bookingId: booking.id, tenantId },
        automatic_payment_methods: { enabled: true },
      },
      { stripeAccount: tenant.stripeAccountId ?? undefined }
    );

    await prisma.payment.create({
      data: {
        tenantId,
        bookingId: booking.id,
        stripePaymentIntentId: paymentIntent.id,
        amount: chargeAmount,
        currency: tenant.settings?.currency?.toLowerCase() ?? "usd",
        status: "PENDING",
        isDeposit: payDeposit,
      },
    });

    // Schedule cancel-unpaid job — fires in 15 min if payment never arrives
    await scheduleNewBookingJobs(booking.id);

    return reply.status(201).send({
      booking,
      clientSecret: paymentIntent.client_secret,
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
      stripeAccount: tenant.stripeAccountId,
    });
  });

  // POST /api/bookings/manual  — walk-in / admin-created booking (no Stripe)
  fastify.post(
    "/manual",
    { preHandler: fastify.authorize("ADMIN", "STAFF", "SUPER_ADMIN") },
    async (req, reply) => {
      const user = req.user as JwtPayload;
      const tenantId = user.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

      const manualBookingSchema = z.object({
        serviceId: z.string().min(1),
        staffId: z.string().min(1),
        startTime: z.string().datetime(),
        customerName: z.string().min(2).max(100),
        customerEmail: z.string().email(),
        customerPhone: z.string().min(7).max(20),
        notes: z.string().max(1000).optional(),
      });

      const body = manualBookingSchema.safeParse(req.body);
      if (!body.success) {
        return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
      }

      const { serviceId, staffId, startTime, customerName, customerEmail, customerPhone, notes } =
        body.data;

      const slots = await getAvailableSlots({
        tenantId,
        serviceId,
        staffId,
        date: startTime.split("T")[0],
      });
      const slot = slots.find((s) => s.start === startTime && s.staffId === staffId && s.available);
      if (!slot) {
        return reply.status(409).send({ error: "Selected time slot is no longer available" });
      }

      const service = await prisma.service.findFirst({ where: { id: serviceId, tenantId } });
      if (!service) return reply.status(404).send({ error: "Service not found" });

      const endTime = new Date(new Date(startTime).getTime() + service.duration * 60000);

      const booking = await prisma.booking.create({
        data: {
          tenantId,
          serviceId,
          staffId,
          customerId: user.sub,
          customerName,
          customerEmail,
          customerPhone,
          notes,
          startTime: new Date(startTime),
          endTime,
          totalAmount: service.price,
          depositAmount: 0,
          status: "CONFIRMED",
        },
        include: { service: true, staff: { include: { user: { select: { name: true } } } } },
      });

      await scheduleConfirmedBookingJobs(booking.id, booking.startTime);

      return reply.status(201).send({ booking });
    }
  );

  // GET /api/bookings/:id
  fastify.get("/:id", { preHandler: fastify.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const booking = await prisma.booking.findFirst({
      where: { id, tenantId },
      include: {
        service: true,
        staff: { include: { user: { select: { name: true, email: true } } } },
        payments: true,
      },
    });

    if (!booking) return reply.status(404).send({ error: "Booking not found" });
    return reply.send({ booking });
  });

  // PATCH /api/bookings/:id/status
  fastify.patch("/:id/status", { preHandler: fastify.authorize("ADMIN", "STAFF", "SUPER_ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const body = bookingStatusSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error" });
    }

    const booking = await prisma.booking.update({
      where: { id, tenantId },
      data: { status: body.data.status },
      include: { service: true, payments: true },
    });

    if (body.data.status === "CONFIRMED") {
      await scheduleConfirmedBookingJobs(booking.id, booking.startTime);
    }

    return reply.send({ booking });
  });

  // DELETE /api/bookings/:id  (cancel)
  fastify.delete("/:id", { preHandler: fastify.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    await prisma.booking.update({
      where: { id, tenantId },
      data: { status: "CANCELLED" },
    });

    return reply.status(204).send();
  });
}
