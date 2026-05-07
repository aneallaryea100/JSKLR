import fp from "fastify-plugin";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import type { Role } from "@prisma/client";
import type { JwtPayload } from "../types";
import { prisma } from "../config/prisma";

// Augment @fastify/jwt so req.user is typed as JwtPayload
declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: JwtPayload;
    user: JwtPayload;
  }
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    authorize: (...roles: Role[]) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export default fp(async function authPlugin(fastify: FastifyInstance) {
  fastify.decorate(
    "authenticate",
    async function (req: FastifyRequest, reply: FastifyReply) {
      try {
        await req.jwtVerify();
      } catch (err) {
        reply.status(401).send({ error: "Unauthorized", message: "Invalid or expired token" });
      }
    }
  );

  fastify.decorate(
    "authorize",
    function (...roles: Role[]) {
      return async function (req: FastifyRequest, reply: FastifyReply) {
        try {
          await req.jwtVerify();
        } catch {
          return reply.status(401).send({ error: "Unauthorized" });
        }

        if (!roles.includes(req.user.role)) {
          return reply.status(403).send({ error: "Forbidden", message: "Insufficient permissions" });
        }
      };
    }
  );
});
