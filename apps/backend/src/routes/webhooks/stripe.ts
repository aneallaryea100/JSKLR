import type { FastifyInstance } from "fastify";
import { stripe } from "../../config/stripe";
import { prisma } from "../../config/prisma";
import { env } from "../../config/env";
import { scheduleConfirmedBookingJobs } from "../../services/scheduling.service";

export default async function stripeWebhookRoutes(fastify: FastifyInstance) {
  fastify.addContentTypeParser("application/json", { parseAs: "buffer" }, (req, body, done) => {
    done(null, body);
  });

  fastify.post("/stripe", async (req, reply) => {
    const sig = req.headers["stripe-signature"] as string;

    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body as Buffer, sig, env.STRIPE_WEBHOOK_SECRET);
    } catch (err: any) {
      return reply.status(400).send({ error: `Webhook Error: ${err.message}` });
    }

    switch (event.type) {
      case "payment_intent.succeeded": {
        const pi = event.data.object as any;
        const bookingId = pi.metadata?.bookingId;
        if (!bookingId) break;

        await prisma.payment.updateMany({
          where: { stripePaymentIntentId: pi.id },
          data: { status: "SUCCEEDED", stripeChargeId: pi.latest_charge },
        });

        const booking = await prisma.booking.update({
          where: { id: bookingId },
          data: { status: "CONFIRMED", stripePaymentId: pi.id },
          include: { service: true, staff: { include: { user: true } } },
        });

        // Queue confirmation email + 24h reminder
        await scheduleConfirmedBookingJobs(booking.id, booking.startTime);
        break;
      }

      case "payment_intent.payment_failed": {
        const pi = event.data.object as any;
        await prisma.payment.updateMany({
          where: { stripePaymentIntentId: pi.id },
          data: { status: "FAILED" },
        });
        break;
      }

      case "account.updated": {
        const account = event.data.object as any;
        if (account.charges_enabled && account.details_submitted) {
          await prisma.tenant.updateMany({
            where: { stripeAccountId: account.id },
            data: { stripeOnboarded: true },
          });
        }
        break;
      }

      default:
        break;
    }

    return reply.send({ received: true });
  });
}
