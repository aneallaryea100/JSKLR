import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../config/prisma";

export default async function adminRoutes(fastify: FastifyInstance) {
  // All admin routes require SUPER_ADMIN
  fastify.addHook("preHandler", fastify.authorize("SUPER_ADMIN"));

  // GET /api/admin/tenants
  fastify.get("/tenants", async (req, reply) => {
    const query = z
      .object({
        page: z.coerce.number().min(1).default(1),
        limit: z.coerce.number().min(1).max(100).default(20),
        search: z.string().optional(),
        plan: z.enum(["FREE", "BASIC", "PRO"]).optional(),
        isActive: z.coerce.boolean().optional(),
      })
      .safeParse(req.query);

    if (!query.success) return reply.status(400).send({ error: "Validation error" });

    const { page, limit, search, plan, isActive } = query.data;

    const where: any = {};
    if (search) where.OR = [{ name: { contains: search, mode: "insensitive" } }, { slug: { contains: search, mode: "insensitive" } }];
    if (plan) where.plan = plan;
    if (isActive !== undefined) where.isActive = isActive;

    const [total, tenants] = await Promise.all([
      prisma.tenant.count({ where }),
      prisma.tenant.findMany({
        where,
        include: {
          settings: true,
          _count: { select: { bookings: true, users: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return reply.send({ tenants, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } });
  });

  // PATCH /api/admin/tenants/:id/status
  fastify.patch("/tenants/:id/status", async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z.object({ isActive: z.boolean() }).safeParse(req.body);
    if (!body.success) return reply.status(400).send({ error: "Validation error" });

    const tenant = await prisma.tenant.update({
      where: { id },
      data: { isActive: body.data.isActive },
    });

    return reply.send({ tenant });
  });

  // GET /api/admin/analytics
  fastify.get("/analytics", async (_req, reply) => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalTenants,
      activeTenants,
      totalBookings,
      bookingsThisMonth,
      totalRevenue,
      revenueThisMonth,
      tenantsByPlan,
    ] = await Promise.all([
      prisma.tenant.count(),
      prisma.tenant.count({ where: { isActive: true } }),
      prisma.booking.count(),
      prisma.booking.count({ where: { createdAt: { gte: startOfMonth } } }),
      prisma.payment.aggregate({ where: { status: "SUCCEEDED" }, _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { status: "SUCCEEDED", createdAt: { gte: startOfMonth } }, _sum: { amount: true } }),
      prisma.tenant.groupBy({ by: ["plan"], _count: { id: true } }),
    ]);

    return reply.send({
      tenants: { total: totalTenants, active: activeTenants, inactive: totalTenants - activeTenants },
      bookings: { total: totalBookings, thisMonth: bookingsThisMonth },
      revenue: { total: totalRevenue._sum.amount ?? 0, thisMonth: revenueThisMonth._sum.amount ?? 0 },
      planBreakdown: tenantsByPlan.reduce((acc, p) => ({ ...acc, [p.plan]: p._count.id }), {}),
    });
  });
}
