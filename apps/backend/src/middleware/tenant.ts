import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import fp from "fastify-plugin";
import { prisma } from "../config/prisma";
import type { Tenant } from "@prisma/client";

declare module "fastify" {
  interface FastifyRequest {
    tenant: Tenant | null;
  }
}

function extractSlug(host: string): string | null {
  // host could be: "slug.platform.com" or "www.custom-domain.com"
  const parts = host.split(".");
  // If it's a subdomain (3+ parts), the first part is the slug
  if (parts.length >= 3) {
    return parts[0];
  }
  return null;
}

export default fp(async function tenantMiddleware(fastify: FastifyInstance) {
  fastify.decorateRequest("tenant", null);

  fastify.addHook("onRequest", async (req: FastifyRequest, reply: FastifyReply) => {
    // Skip tenant resolution for super-admin and auth routes
    const url = req.url;
    if (url.startsWith("/api/admin") || url.startsWith("/api/auth/register")) {
      req.tenant = null;
      return;
    }

    const host = req.headers.host ?? "";
    const slug = extractSlug(host);

    if (!slug) {
      req.tenant = null;
      return;
    }

    // Try slug first, then custom domain
    const tenant = await prisma.tenant.findFirst({
      where: {
        OR: [{ slug }, { customDomain: host }],
        isActive: true,
      },
      include: { settings: true },
    });

    req.tenant = tenant;
  });
});
