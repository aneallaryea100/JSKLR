import { randomBytes, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import type { RegisterInput, LoginInput } from "../routes/auth/schemas";
import type { Role } from "@prisma/client";

const scryptAsync = promisify(scrypt);

const SALT_LENGTH = 32;
const KEY_LENGTH = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH).toString("hex");
  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `${salt}:${derivedKey.toString("hex")}`;
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const [salt, storedKey] = hash.split(":");
  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  const storedBuffer = Buffer.from(storedKey, "hex");
  return timingSafeEqual(derivedKey, storedBuffer);
}

export async function registerBusinessOwner(input: RegisterInput) {
  const existing = await prisma.tenant.findUnique({ where: { slug: input.slug } });
  if (existing) {
    throw Object.assign(new Error("Slug already taken"), { statusCode: 409 });
  }

  const existingUser = await prisma.user.findFirst({
    where: { email: input.email, tenantId: null },
  });
  if (existingUser) {
    throw Object.assign(new Error("Email already registered"), { statusCode: 409 });
  }

  const passwordHash = await hashPassword(input.password);

  const tenant = await prisma.tenant.create({
    data: {
      name: input.businessName,
      slug: input.slug,
      plan: input.plan,
      settings: {
        create: {},
      },
      users: {
        create: {
          name: input.name,
          email: input.email,
          passwordHash,
          role: "ADMIN",
        },
      },
    },
    include: {
      users: true,
      settings: true,
    },
  });

  const user = tenant.users[0];
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash: _, ...safeUser } = user;
  return { tenant, user: safeUser };
}

export async function loginUser(input: LoginInput, tenantId?: string) {
  const user = await prisma.user.findFirst({
    where: {
      email: input.email,
      ...(tenantId ? { tenantId } : {}),
      isActive: true,
    },
    include: { tenant: true },
  });

  if (!user) {
    throw Object.assign(new Error("Invalid credentials"), { statusCode: 401 });
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw Object.assign(new Error("Invalid credentials"), { statusCode: 401 });
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash: _, ...safeUser } = user;
  return safeUser;
}

export async function saveRefreshToken(userId: string, token: string) {
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return prisma.refreshToken.create({
    data: { userId, token, expiresAt },
  });
}

export async function rotateRefreshToken(oldToken: string) {
  const stored = await prisma.refreshToken.findUnique({
    where: { token: oldToken },
    include: { user: { include: { tenant: true } } },
  });

  if (!stored || stored.expiresAt < new Date()) {
    await prisma.refreshToken.deleteMany({ where: { token: oldToken } }).catch(() => {});
    throw Object.assign(new Error("Refresh token invalid or expired"), { statusCode: 401 });
  }

  await prisma.refreshToken.delete({ where: { token: oldToken } });

  return stored.user;
}

export async function revokeRefreshToken(token: string) {
  await prisma.refreshToken.deleteMany({ where: { token } }).catch(() => {});
}

export function buildJwtPayload(user: {
  id: string;
  email: string;
  role: Role;
  tenantId: string | null;
}) {
  return {
    sub: user.id,
    email: user.email,
    role: user.role,
    tenantId: user.tenantId,
  };
}
