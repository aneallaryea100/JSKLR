import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import type { JwtPayload } from "../../types";

const createSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  staffId: z.string().optional().nullable(),
  reason: z.string().max(200).optional().nullable(),
});

export default async function blockedDatesRoutes(fastify: FastifyInstance) {
  // GET /api/blocked-dates
  fastify.get("/", { preHandler: fastify.authenticate }, async (req, reply) => {
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const query = z
      .object({
        staffId: z.string().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
      })
      .safeParse(req.query);

    if (!query.success) return reply.status(400).send({ error: "Invalid query params" });
    const { staffId, from, to } = query.data;

    const blockedDates = await prisma.blockedDate.findMany({
      where: {
        tenantId,
        ...(staffId ? { staffId } : {}),
        ...(from || to
          ? {
              date: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to + "T23:59:59.999Z") } : {}),
              },
            }
          : {}),
      },
      orderBy: { date: "asc" },
    });

    return reply.send({ blockedDates });
  });

  // POST /api/blocked-dates
  fastify.post(
    "/",
    { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") },
    async (req, reply) => {
      const user = req.user as JwtPayload;
      const tenantId = user.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

      const body = createSchema.safeParse(req.body);
      if (!body.success) {
        return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
      }

      const { date, endDate, staffId, reason } = body.data;

      // Build list of dates (single date or range)
      const dates: Date[] = [];
      const start = new Date(date + "T00:00:00.000Z");
      const end = endDate ? new Date(endDate + "T00:00:00.000Z") : start;

      if (end < start) {
        return reply.status(400).send({ error: "endDate must be on or after date" });
      }

      for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
        dates.push(new Date(d));
      }

      const created = await prisma.blockedDate.createMany({
        data: dates.map((d) => ({
          tenantId,
          date: d,
          staffId: staffId ?? null,
          reason: reason ?? null,
        })),
        skipDuplicates: true,
      });

      const blockedDates = await prisma.blockedDate.findMany({
        where: {
          tenantId,
          date: { gte: start, lte: new Date(end.getTime() + 86400000 - 1) },
          ...(staffId ? { staffId } : { staffId: null }),
        },
        orderBy: { date: "asc" },
      });

      return reply.status(201).send({ blockedDates, count: created.count });
    }
  );

  // DELETE /api/blocked-dates/:id
  fastify.delete(
    "/:id",
    { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const user = req.user as JwtPayload;
      const tenantId = user.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

      const existing = await prisma.blockedDate.findFirst({ where: { id, tenantId } });
      if (!existing) return reply.status(404).send({ error: "Blocked date not found" });

      await prisma.blockedDate.delete({ where: { id } });
      return reply.status(204).send();
    }
  );
}
