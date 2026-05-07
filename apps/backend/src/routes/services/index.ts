import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import type { JwtPayload } from "../../types";

const createServiceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  duration: z.number().int().min(5).max(480),
  price: z.number().min(0),
  depositAmount: z.number().min(0).optional().nullable(),
  imageUrl: z.string().url().optional().nullable(),
  staffIds: z.array(z.string()).optional(),
});

const updateServiceSchema = createServiceSchema.partial();

export default async function serviceRoutes(fastify: FastifyInstance) {
  // GET /api/services
  fastify.get("/", async (req, reply) => {
    const tenantId = req.tenant?.id ?? (req.user as JwtPayload | undefined)?.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const services = await prisma.service.findMany({
      where: { tenantId, isActive: true },
      include: { staffServices: { include: { staff: { include: { user: true } } } } },
      orderBy: { name: "asc" },
    });

    return reply.send({ services });
  });

  // POST /api/services
  fastify.post("/", { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") }, async (req, reply) => {
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const body = createServiceSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
    }

    const { staffIds, ...serviceData } = body.data;

    const service = await prisma.service.create({
      data: {
        ...serviceData,
        tenantId,
        ...(staffIds?.length && {
          staffServices: {
            create: staffIds.map((staffId) => ({ staffId })),
          },
        }),
      },
      include: { staffServices: { include: { staff: { include: { user: true } } } } },
    });

    return reply.status(201).send({ service });
  });

  // GET /api/services/:id
  fastify.get("/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const tenantId = req.tenant?.id ?? (req.user as JwtPayload | undefined)?.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const service = await prisma.service.findFirst({
      where: { id, tenantId },
      include: { staffServices: { include: { staff: { include: { user: true } } } } },
    });

    if (!service) return reply.status(404).send({ error: "Service not found" });

    return reply.send({ service });
  });

  // PATCH /api/services/:id
  fastify.patch("/:id", { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const body = updateServiceSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
    }

    const { staffIds, ...serviceData } = body.data;

    const service = await prisma.service.update({
      where: { id },
      data: {
        ...serviceData,
        ...(staffIds !== undefined && {
          staffServices: {
            deleteMany: {},
            create: staffIds.map((staffId) => ({ staffId })),
          },
        }),
      },
      include: { staffServices: { include: { staff: { include: { user: true } } } } },
    });

    return reply.send({ service });
  });

  // DELETE /api/services/:id
  fastify.delete("/:id", { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    await prisma.service.update({
      where: { id, tenantId },
      data: { isActive: false },
    });

    return reply.status(204).send();
  });
}
