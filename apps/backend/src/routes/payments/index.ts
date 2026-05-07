import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { stripe } from "../../config/stripe";
import type { JwtPayload } from "../../types";

const listPaymentsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  status: z.enum(["PENDING", "SUCCEEDED", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED"]).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

function toCsv(rows: any[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]).join(",");
  const lines = rows.map((r) =>
    Object.values(r)
      .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
      .join(",")
  );
  return [headers, ...lines].join("\n");
}

export default async function paymentRoutes(fastify: FastifyInstance) {
  // GET /api/payments
  fastify.get("/", { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") }, async (req, reply) => {
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const query = listPaymentsQuerySchema.safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: "Validation error" });
    }

    const { page, limit, status, from, to } = query.data;

    const where: any = { tenantId };
    if (status) where.status = status;
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }

    const [total, payments] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({
        where,
        include: { booking: { include: { service: true } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return reply.send({
      payments,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  });

  // POST /api/payments/refund/:bookingId
  fastify.post("/refund/:bookingId", { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") }, async (req, reply) => {
    const { bookingId } = req.params as { bookingId: string };
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const body = z.object({ amount: z.number().min(0).optional() }).safeParse(req.body);
    if (!body.success) return reply.status(400).send({ error: "Validation error" });

    const payment = await prisma.payment.findFirst({
      where: { bookingId, tenantId, status: "SUCCEEDED" },
    });

    if (!payment) return reply.status(404).send({ error: "Payment not found or not eligible for refund" });

    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    const refundAmountCents = body.data.amount
      ? Math.round(body.data.amount * 100)
      : Math.round(payment.amount * 100);

    const refund = await stripe.refunds.create(
      {
        payment_intent: payment.stripePaymentIntentId,
        amount: refundAmountCents,
      },
      { stripeAccount: tenant?.stripeAccountId ?? undefined }
    );

    const isFullRefund = refundAmountCents >= Math.round(payment.amount * 100);

    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED",
        refundedAmount: (body.data.amount ?? payment.amount),
        stripeRefundId: refund.id,
      },
    });

    if (isFullRefund) {
      await prisma.booking.update({ where: { id: bookingId }, data: { status: "CANCELLED" } });
    }

    return reply.send({ refund: { id: refund.id, amount: refundAmountCents / 100, status: refund.status } });
  });

  // GET /api/payments/export
  fastify.get("/export", { preHandler: fastify.authorize("ADMIN", "SUPER_ADMIN") }, async (req, reply) => {
    const user = req.user as JwtPayload;
    const tenantId = user.tenantId;
    if (!tenantId) return reply.status(400).send({ error: "Tenant context required" });

    const query = z.object({ from: z.string().optional(), to: z.string().optional() }).safeParse(req.query);
    const { from, to } = query.success ? query.data : {};

    const where: any = { tenantId, status: "SUCCEEDED" };
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }

    const payments = await prisma.payment.findMany({
      where,
      include: { booking: { include: { service: true } } },
      orderBy: { createdAt: "desc" },
    });

    const rows = payments.map((p) => ({
      id: p.id,
      date: p.createdAt.toISOString(),
      customer: p.booking.customerName,
      email: p.booking.customerEmail,
      service: p.booking.service.name,
      amount: p.amount,
      currency: p.currency.toUpperCase(),
      isDeposit: p.isDeposit ? "Yes" : "No",
      status: p.status,
    }));

    const csv = toCsv(rows);
    reply.header("Content-Type", "text/csv");
    reply.header("Content-Disposition", `attachment; filename="payments-export.csv"`);
    return reply.send(csv);
  });
}
