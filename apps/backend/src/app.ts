import Fastify from "fastify";
import fastifyJwt from "@fastify/jwt";
import fastifyCookie from "@fastify/cookie";
import fastifyCors from "@fastify/cors";
import fastifyHelmet from "@fastify/helmet";
import fastifyRateLimit from "@fastify/rate-limit";
import fp from "fastify-plugin";

import { env } from "./config/env";
import { redis } from "./config/redis";

import tenantMiddleware from "./middleware/tenant";
import authPlugin from "./plugins/auth";

import authRoutes from "./routes/auth";
import tenantRoutes from "./routes/tenants";
import serviceRoutes from "./routes/services";
import staffRoutes from "./routes/staff";
import bookingRoutes from "./routes/bookings";
import availabilityRoutes from "./routes/availability";
import paymentRoutes from "./routes/payments";
import adminRoutes from "./routes/admin";
import blockedDatesRoutes from "./routes/blocked-dates";
import stripeWebhookRoutes from "./routes/webhooks/stripe";

export async function buildApp() {
  const fastify = Fastify({
    logger: {
      level: env.NODE_ENV === "production" ? "info" : "debug",
    },
  });

  // Security
  await fastify.register(fastifyHelmet, { contentSecurityPolicy: false });

  // CORS
  await fastify.register(fastifyCors, {
    origin: [env.FRONTEND_URL, /\.jsklr\.com$/],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });

  // Rate limiting
  await fastify.register(fastifyRateLimit, {
    global: true,
    max: 200,
    timeWindow: "1 minute",
    redis,
  });

  // Cookies
  await fastify.register(fastifyCookie, {
    secret: env.JWT_SECRET,
  });

  // JWT
  await fastify.register(fastifyJwt, {
    secret: env.JWT_SECRET,
    cookie: { cookieName: "accessToken", signed: false },
  });

  // Tenant middleware (runs on every request)
  await fastify.register(tenantMiddleware);

  // Auth helpers
  await fastify.register(authPlugin);

  // Stripe webhooks (raw body required — register before JSON parser)
  await fastify.register(stripeWebhookRoutes, { prefix: "/api/webhooks" });

  // API routes
  await fastify.register(authRoutes, { prefix: "/api/auth" });
  await fastify.register(tenantRoutes, { prefix: "/api/tenants" });
  await fastify.register(serviceRoutes, { prefix: "/api/services" });
  await fastify.register(staffRoutes, { prefix: "/api/staff" });
  await fastify.register(bookingRoutes, { prefix: "/api/bookings" });
  await fastify.register(availabilityRoutes, { prefix: "/api/availability" });
  await fastify.register(paymentRoutes, { prefix: "/api/payments" });
  await fastify.register(adminRoutes, { prefix: "/api/admin" });
  await fastify.register(blockedDatesRoutes, { prefix: "/api/blocked-dates" });

  // Health check
  fastify.get("/health", async () => ({ status: "ok", timestamp: new Date().toISOString() }));

  // Global error handler
  fastify.setErrorHandler((error, req, reply) => {
    const statusCode = (error as any).statusCode ?? error.statusCode ?? 500;
    fastify.log.error(error);
    reply.status(statusCode).send({
      error: error.message ?? "Internal Server Error",
      statusCode,
    });
  });

  return fastify;
}
