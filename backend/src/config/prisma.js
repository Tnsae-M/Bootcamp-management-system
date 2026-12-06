import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

export const resolvePrismaLogLevels = (env = process.env) => {
  const levels = env?.NODE_ENV === "development" ? ["error", "warn"] : ["error"];
  if (env?.PRISMA_LOG_QUERIES === "true") {
    levels.push("query");
  }
  return levels;
};

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: resolvePrismaLogLevels(),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;

