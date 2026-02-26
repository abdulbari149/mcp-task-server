import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { getEnv } from "../config/env.js";

const env = getEnv();
const globalForPrisma = globalThis;
const adapter = new PrismaPg({ connectionString: env.databaseUrl });

export const prisma =
  globalForPrisma.__mcpPrismaClient ||
  new PrismaClient({
    adapter,
    log: env.nodeEnv === "development" ? ["error", "warn"] : ["error"],
  });

if (env.nodeEnv !== "production") {
  globalForPrisma.__mcpPrismaClient = prisma;
}

export async function disconnectPrisma() {
  await prisma.$disconnect();
}
