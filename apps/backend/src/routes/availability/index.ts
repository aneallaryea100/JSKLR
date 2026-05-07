import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getAvailableSlots } from "../../services/availability.service";

const slotsQuerySchema = z.object({
  serviceId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  staffId: z.string().optional(),
});

export default async function availabilityRoutes(fastify: FastifyInstance) {
  // GET /api/availability/slots?serviceId=&date=&staffId=
  fastify.get("/slots", async (req, reply) => {
    const tenantId = req.tenant?.id ?? (req.user as any)?.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const query = slotsQuerySchema.safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: "Validation error", issues: query.error.flatten() });
    }

    const slots = await getAvailableSlots({ tenantId, ...query.data });
    return reply.send({ slots });
  });
}
