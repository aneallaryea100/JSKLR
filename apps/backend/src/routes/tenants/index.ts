import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { stripe } from "../../config/stripe";
import { env } from "../../config/env";
import type { JwtPayload } from "../../types";

const updateTenantSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  logoUrl: z.string().url().optional().nullable(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  customDomain: z.string().optional().nullable(),
});

const updateSettingsSchema = z.object({
  currency: z.string().length(3).optional(),
  timezone: z.string().optional(),
  depositPercentage: z.number().min(0).max(100).optional(),
  depositFixed: z.number().min(0).optional().nullable(),
  cancellationPolicy: z.string().max(1000).optional(),
  bufferTime: z.number().min(0).max(120).optional(),
  emailNotifications: z.boolean().optional(),
  smsNotifications: z.boolean().optional(),
  requireDeposit: z.boolean().optional(),
});

export default async function tenantRoutes(fastify: FastifyInstance) {
  // GET /api/tenants/:id
  fastify.get("/:id", { preHandler: fastify.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;

    if (user.role !== "SUPER_ADMIN" && user.tenantId !== id) {
      return reply.status(403).send({ error: "Forbidden" });
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: { settings: true },
    });

    if (!tenant) return reply.status(404).send({ error: "Tenant not found" });

    return reply.send({ tenant });
  });

  // PATCH /api/tenants/:id
  fastify.patch("/:id", { preHandler: fastify.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;

    if (user.role !== "SUPER_ADMIN" && user.tenantId !== id) {
      return reply.status(403).send({ error: "Forbidden" });
    }

    const body = updateTenantSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
    }

    const tenant = await prisma.tenant.update({
      where: { id },
      data: body.data,
      include: { settings: true },
    });

    return reply.send({ tenant });
  });

  // PATCH /api/tenants/:id/settings
  fastify.patch("/:id/settings", { preHandler: fastify.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;

    if (user.role !== "SUPER_ADMIN" && user.tenantId !== id) {
      return reply.status(403).send({ error: "Forbidden" });
    }

    const body = updateSettingsSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
    }

    const settings = await prisma.tenantSettings.upsert({
      where: { tenantId: id },
      update: body.data,
      create: { tenantId: id, ...body.data },
    });

    return reply.send({ settings });
  });

  // GET /api/tenants/:id/analytics
  fastify.get("/:id/analytics", { preHandler: fastify.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;

    if (user.role !== "SUPER_ADMIN" && user.tenantId !== id) {
      return reply.status(403).send({ error: "Forbidden" });
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfToday.getDate() - startOfToday.getDay());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      bookingsToday,
      bookingsWeek,
      bookingsMonth,
      revenueToday,
      revenueWeek,
      revenueMonth,
      upcomingBookings,
      recentPayments,
    ] = await Promise.all([
      prisma.booking.count({ where: { tenantId: id, createdAt: { gte: startOfToday } } }),
      prisma.booking.count({ where: { tenantId: id, createdAt: { gte: startOfWeek } } }),
      prisma.booking.count({ where: { tenantId: id, createdAt: { gte: startOfMonth } } }),
      prisma.payment.aggregate({
        where: { tenantId: id, status: "SUCCEEDED", createdAt: { gte: startOfToday } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: { tenantId: id, status: "SUCCEEDED", createdAt: { gte: startOfWeek } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: { tenantId: id, status: "SUCCEEDED", createdAt: { gte: startOfMonth } },
        _sum: { amount: true },
      }),
      prisma.booking.findMany({
        where: { tenantId: id, startTime: { gte: now }, status: "CONFIRMED" },
        include: { service: true, staff: { include: { user: true } } },
        orderBy: { startTime: "asc" },
        take: 10,
      }),
      prisma.payment.findMany({
        where: { tenantId: id },
        include: { booking: { include: { service: true } } },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    return reply.send({
      bookings: { today: bookingsToday, week: bookingsWeek, month: bookingsMonth },
      revenue: {
        today: revenueToday._sum.amount ?? 0,
        week: revenueWeek._sum.amount ?? 0,
        month: revenueMonth._sum.amount ?? 0,
      },
      upcomingBookings,
      recentPayments,
    });
  });

  // POST /api/tenants/:id/stripe/connect
  fastify.post("/:id/stripe/connect", { preHandler: fastify.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;

    if (user.tenantId !== id && user.role !== "SUPER_ADMIN") {
      return reply.status(403).send({ error: "Forbidden" });
    }

    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) return reply.status(404).send({ error: "Tenant not found" });

    let accountId = tenant.stripeAccountId;

    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "express",
        metadata: { tenantId: id },
      });
      accountId = account.id;
      await prisma.tenant.update({ where: { id }, data: { stripeAccountId: accountId } });
    }

    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${env.FRONTEND_URL}/dashboard/settings/stripe?refresh=true`,
      return_url: `${env.FRONTEND_URL}/dashboard/settings/stripe?success=true`,
      type: "account_onboarding",
    });

    return reply.send({ url: accountLink.url });
  });
}
