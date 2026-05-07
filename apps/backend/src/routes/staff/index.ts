import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { hashPassword } from "../../services/auth.service";
import type { JwtPayload } from "../../types";

const createStaffSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  bio: z.string().max(500).optional(),
  serviceIds: z.array(z.string()).optional(),
});

const updateStaffSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  bio: z.string().max(500).optional().nullable(),
  isActive: z.boolean().optional(),
  serviceIds: z.array(z.string()).optional(),
});

const availabilitySchema = z.array(
  z.object({
    dayOfWeek: z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().regex(/^\d{2}:\d{2}$/),
    isActive: z.boolean().default(true),
  })
);

export default async function staffRoutes(fastify: FastifyInstance) {
  // GET /api/staff
  fastify.get("/", async (req, reply) => {
    const tenantId = req.tenant?.id ?? (req.user as JwtPayload | undefined)?.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const staff = await prisma.staff.findMany({
      where: { tenantId, isActive: true },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true } },
        staffServices: { include: { service: true } },
        availability: true,
      },
      orderBy: { user: { name: "asc" } },
    });

    return reply.send({ staff });
  });

  // POST /api/staff
  fastify.post("/", { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") }, async (req, reply) => {
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const body = createStaffSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
    }

    const { name, email, password, bio, serviceIds } = body.data;
    const passwordHash = await hashPassword(password);

    // Create user first to avoid Prisma unchecked/checked union ambiguity
    const newUser = await prisma.user.create({
      data: { name, email, passwordHash, role: "STAFF" as const, tenantId },
    });

    const staff = await prisma.staff.create({
      data: {
        tenantId,
        bio,
        userId: newUser.id,
        staffServices: serviceIds?.length
          ? { create: serviceIds.map((serviceId) => ({ serviceId })) }
          : undefined,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        staffServices: { include: { service: true } },
        availability: true,
      },
    });

    return reply.status(201).send({ staff });
  });

  // GET /api/staff/:id
  fastify.get("/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const tenantId = req.tenant?.id ?? (req.user as JwtPayload | undefined)?.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const staff = await prisma.staff.findFirst({
      where: { id, tenantId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true } },
        staffServices: { include: { service: true } },
        availability: true,
      },
    });

    if (!staff) return reply.status(404).send({ error: "Staff not found" });
    return reply.send({ staff });
  });

  // PATCH /api/staff/:id
  fastify.patch("/:id", { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const body = updateStaffSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
    }

    const { name, bio, isActive, serviceIds } = body.data;

    const staff = await prisma.staff.update({
      where: { id, tenantId },
      data: {
        bio,
        isActive,
        ...(name && { user: { update: { name } } }),
        ...(serviceIds !== undefined && {
          staffServices: {
            deleteMany: {},
            create: serviceIds.map((serviceId) => ({ serviceId })),
          },
        }),
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        staffServices: { include: { service: true } },
        availability: true,
      },
    });

    return reply.send({ staff });
  });

  // DELETE /api/staff/:id
  fastify.delete("/:id", { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    await prisma.staff.update({ where: { id, tenantId }, data: { isActive: false } });
    return reply.status(204).send();
  });

  // GET /api/staff/:id/availability
  fastify.get("/:id/availability", async (req, reply) => {
    const { id } = req.params as { id: string };
    const tenantId = req.tenant?.id ?? (req.user as JwtPayload | undefined)?.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const availability = await prisma.availability.findMany({
      where: { staffId: id },
      orderBy: { dayOfWeek: "asc" },
    });

    return reply.send({ availability });
  });

  // PUT /api/staff/:id/availability
  fastify.put("/:id/availability", { preHandler: fastify.authorize("ADMIN", "STAFF", "SUPER_ADMIN") }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = availabilitySchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
    }

    await prisma.availability.deleteMany({ where: { staffId: id } });

    const availability = await prisma.availability.createMany({
      data: body.data.map((slot) => ({ ...slot, staffId: id })),
    });

    const result = await prisma.availability.findMany({ where: { staffId: id } });
    return reply.send({ availability: result });
  });
}
