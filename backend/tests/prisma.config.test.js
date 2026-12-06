import { describe, test, expect } from "vitest";
import { resolvePrismaLogLevels } from "../src/config/prisma.js";

describe("resolvePrismaLogLevels", () => {
  test("excludes query logs by default in development", () => {
    expect(resolvePrismaLogLevels({ NODE_ENV: "development" })).toEqual(["error", "warn"]);
  });

  test("defaults to error only in production and test", () => {
    expect(resolvePrismaLogLevels({ NODE_ENV: "production" })).toEqual(["error"]);
    expect(resolvePrismaLogLevels({ NODE_ENV: "test" })).toEqual(["error"]);
  });

  test("includes query logs only when PRISMA_LOG_QUERIES is true", () => {
    expect(
      resolvePrismaLogLevels({ NODE_ENV: "development", PRISMA_LOG_QUERIES: "true" })
    ).toEqual(["error", "warn", "query"]);
    expect(
      resolvePrismaLogLevels({ NODE_ENV: "production", PRISMA_LOG_QUERIES: "true" })
    ).toEqual(["error", "query"]);
    expect(
      resolvePrismaLogLevels({ NODE_ENV: "development", PRISMA_LOG_QUERIES: "false" })
    ).toEqual(["error", "warn"]);
  });
});
