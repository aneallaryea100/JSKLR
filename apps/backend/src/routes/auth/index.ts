import type { FastifyInstance } from "fastify";
import jwt from "jsonwebtoken";
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "./schemas";
import {
  registerBusinessOwner,
  loginUser,
  saveRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
  buildJwtPayload,
} from "../../services/auth.service";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import type { JwtPayload } from "../../types";

const REFRESH_COOKIE = "refreshToken";
const REFRESH_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 7 * 24 * 60 * 60,
};

function signRefreshToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_REFRESH_SECRET, { expiresIn: "7d" });
}

export default async function authRoutes(fastify: FastifyInstance) {
  // POST /api/auth/register
  fastify.post("/register", async (req, reply) => {
    const body = registerSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
    }

    const { tenant, user } = await registerBusinessOwner(body.data);

    const payload = buildJwtPayload(user as { id: string; email: string; role: any; tenantId: string | null });
    const accessToken = fastify.jwt.sign(payload, { expiresIn: "15m" });
    const refreshToken = signRefreshToken(user.id);

    await saveRefreshToken(user.id, refreshToken);
    reply.setCookie(REFRESH_COOKIE, refreshToken, REFRESH_COOKIE_OPTS);

    return reply.status(201).send({
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
      },
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        plan: tenant.plan,
      },
    });
  });

  // POST /api/auth/login
  fastify.post("/login", async (req, reply) => {
    const body = loginSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error", issues: body.error.flatten() });
    }

    const tenantId = req.tenant?.id;
    const user = await loginUser(body.data, tenantId);

    const payload = buildJwtPayload(user as { id: string; email: string; role: any; tenantId: string | null });
    const accessToken = fastify.jwt.sign(payload, { expiresIn: "15m" });
    const refreshToken = signRefreshToken(user.id);

    await saveRefreshToken(user.id, refreshToken);
    reply.setCookie(REFRESH_COOKIE, refreshToken, REFRESH_COOKIE_OPTS);

    return reply.send({
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
      },
    });
  });

  // POST /api/auth/refresh
  fastify.post("/refresh", async (req, reply) => {
    const token = req.cookies[REFRESH_COOKIE];
    if (!token) {
      return reply.status(401).send({ error: "No refresh token" });
    }

    const user = await rotateRefreshToken(token);

    const payload = buildJwtPayload(user as { id: string; email: string; role: any; tenantId: string | null });
    const accessToken = fastify.jwt.sign(payload, { expiresIn: "15m" });
    const newRefreshToken = signRefreshToken(user.id);

    await saveRefreshToken(user.id, newRefreshToken);
    reply.setCookie(REFRESH_COOKIE, newRefreshToken, REFRESH_COOKIE_OPTS);

    return reply.send({
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
        phone: user.phone ?? null,
        avatarUrl: user.avatarUrl ?? null,
      },
    });
  });

  // POST /api/auth/logout
  fastify.post("/logout", async (req, reply) => {
    const token = req.cookies[REFRESH_COOKIE];
    if (token) {
      await revokeRefreshToken(token);
    }
    reply.clearCookie(REFRESH_COOKIE, { path: "/" });
    return reply.send({ message: "Logged out" });
  });

  // POST /api/auth/forgot-password
  fastify.post("/forgot-password", async (req, reply) => {
    const body = forgotPasswordSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error" });
    }
    return reply.send({ message: "If that email exists, a reset link has been sent." });
  });

  // POST /api/auth/reset-password
  fastify.post("/reset-password", async (req, reply) => {
    const body = resetPasswordSchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Validation error" });
    }
    return reply.send({ message: "Password reset successful" });
  });

  // GET /api/auth/me
  fastify.get("/me", { preHandler: fastify.authenticate }, async (req, reply) => {
    const { sub } = req.user as JwtPayload;
    const user = await prisma.user.findUnique({
      where: { id: sub },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        tenantId: true,
        phone: true,
        avatarUrl: true,
        tenant: {
          select: { id: true, name: true, slug: true, plan: true, logoUrl: true, isActive: true },
        },
      },
    });

    if (!user) return reply.status(404).send({ error: "User not found" });
    return reply.send({ user });
  });
}
