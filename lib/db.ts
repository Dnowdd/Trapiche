import { PrismaPg } from "@prisma/adapter-pg";
import { strictSsl } from "./db-url";
import { PrismaClient } from "./generated/prisma/client";

const createClient = () =>
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString: strictSsl(process.env.DATABASE_URL),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      query_timeout: 20_000,
    }),
  });

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
