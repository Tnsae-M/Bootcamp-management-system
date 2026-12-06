import { describe, test, expect, vi } from "vitest";
import errorMiddleware, {
  createErrorMiddleware,
} from "../src/middleware/error.middleware.js";

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

describe("errorMiddleware - sanitization", () => {
  test("sanitizes PrismaClientValidationError into 400 without leaking query text", () => {
    const err = new Error(
      "\nInvalid `prisma.session.create()` invocation:\n\n{\n  data: {\n    startTime: Invalid Date\n  }\n}\n\nProvided Date object is invalid."
    );
    err.name = "PrismaClientValidationError";

    const res = createMockRes();
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    errorMiddleware(err, {}, res, () => {});
    consoleSpy.mockRestore();

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).not.toMatch(/prisma/i);
    expect(res.body.message).not.toMatch(/invocation/i);
    expect(res.body.message.length).toBeGreaterThan(0);
  });

  test("sanitizes unhandled 500 errors so internal error text never leaks", () => {
    const err = new Error("connect ECONNREFUSED 10.0.0.5:5432 password=secret");
    const res = createMockRes();
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    errorMiddleware(err, {}, res, () => {});
    consoleSpy.mockRestore();

    expect(res.statusCode).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.message).not.toContain("ECONNREFUSED");
    expect(res.body.message).not.toContain("secret");
    expect(res.body.error.details).toBeNull();
  });

  test("preserves explicit 4xx domain error messages", () => {
    const err = new Error("Cannot schedule a session in the past. Please choose a future date and time.");
    err.statusCode = 400;

    const res = createMockRes();
    errorMiddleware(err, {}, res, () => {});

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(
      "Cannot schedule a session in the past. Please choose a future date and time."
    );
  });
});

describe("errorMiddleware - logging", () => {
  test("preserves 4-arg Express error middleware arity and suppresses logs in test env", () => {
    const logger = { warn: vi.fn(), error: vi.fn() };
    const middleware = createErrorMiddleware({ logger });

    expect(middleware.length).toBe(4);
    expect(errorMiddleware.length).toBe(4);

    const err = new Error("Database connection failed");
    middleware(err, { method: "GET", baseUrl: "/api/bootcamps", path: "/" }, createMockRes(), () => {});

    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  test("logs 4xx domain errors as a single concise warn line without query strings or stacks", () => {
    const logger = { warn: vi.fn(), error: vi.fn() };
    const middleware = createErrorMiddleware({ logger, nodeEnv: "development" });

    const err = new Error("Invalid status transition from ACTIVE to SCREENING.");
    err.statusCode = 400;

    middleware(
      err,
      {
        method: "PATCH",
        baseUrl: "/api/bootcamps",
        path: "/123/status",
        originalUrl: "/api/bootcamps/123/status?token=secret123",
        body: { status: "SCREENING", password: "secret" },
        headers: { authorization: "Bearer topsecret" },
      },
      createMockRes(),
      () => {}
    );

    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    const logged = logger.warn.mock.calls[0][0];
    expect(logged).toBe(
      "[HTTP 400] PATCH /api/bootcamps/123/status — Invalid status transition from ACTIVE to SCREENING."
    );
    expect(logged).not.toContain("secret123");
    expect(logged).not.toContain("topsecret");
  });

  test("logs Prisma errors as a single concise error line without multi-line invocation dumps", () => {
    const logger = { warn: vi.fn(), error: vi.fn() };
    const middleware = createErrorMiddleware({ logger, nodeEnv: "development" });

    const validationErr = new Error(
      "\nInvalid `prisma.session.create()` invocation:\n\n{\n  data: {\n    password: \"secretValue\",\n    startTime: Invalid Date\n  }\n}\n\nProvided Date object is invalid."
    );
    validationErr.name = "PrismaClientValidationError";

    middleware(
      validationErr,
      { method: "POST", baseUrl: "/api/sessions", path: "/" },
      createMockRes(),
      () => {}
    );

    const knownErr = new Error(
      "\nInvalid `prisma.user.create()` invocation:\n\n{\n  data: {\n    email: \"a@b.com\"\n  }\n}\n\nUnique constraint failed on the fields: (`email`)"
    );
    knownErr.name = "PrismaClientKnownRequestError";
    knownErr.code = "P2002";

    middleware(
      knownErr,
      { method: "POST", baseUrl: "/api/users", path: "/" },
      createMockRes(),
      () => {}
    );

    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(2);

    const validationLog = logger.error.mock.calls[0][0];
    expect(validationLog).not.toContain("\n");
    expect(validationLog).not.toContain("invocation");
    expect(validationLog).not.toContain("secretValue");
    expect(validationLog).toMatch(
      /^\[PRISMA PrismaClientValidationError\] POST \/api\/sessions\/ -> HTTP 400: /
    );

    const knownLog = logger.error.mock.calls[1][0];
    expect(knownLog).not.toContain("\n");
    expect(knownLog).not.toContain("invocation");
    expect(knownLog).not.toContain("a@b.com");
    expect(knownLog).toMatch(
      /^\[PRISMA PrismaClientKnownRequestError P2002\] POST \/api\/users\/ -> HTTP 409: /
    );

    const malformedPrismaErr = new Error(
      "Invalid `prisma.user.create()` invocation:\n{\n  data: {\n    secret: \"leakMe\""
    );
    malformedPrismaErr.name = "PrismaClientValidationError";

    middleware(
      malformedPrismaErr,
      { method: "POST", baseUrl: "/api/users", path: "/" },
      createMockRes(),
      () => {}
    );

    const malformedLog = logger.error.mock.calls[2][0];
    expect(malformedLog).not.toContain("leakMe");
    expect(malformedLog).toBe(
      "[PRISMA PrismaClientValidationError] POST /api/users/ -> HTTP 400: Invalid request data. Please check your inputs and try again."
    );
  });

  test("logs 5xx errors with header and redacted stack scrubbing secrets and credentials", () => {
    const logger = { warn: vi.fn(), error: vi.fn() };
    const middleware = createErrorMiddleware({ logger, nodeEnv: "production" });

    const err = new Error(
      'Connection failed for postgresql://admin:superSecretPass@localhost:5432/db with Bearer eyJhbGciOi.payload.sig and password="my secret pass"&token=tok_abc&secret=\'quoted secret\''
    );

    middleware(
      err,
      { method: "GET", baseUrl: "/api/reports", path: "/summary" },
      createMockRes(),
      () => {}
    );

    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);

    const logged = logger.error.mock.calls[0][0];
    expect(logged).toMatch(/^\[HTTP 500\] GET \/api\/reports\/summary — Error: /);
    expect(logged).not.toContain("superSecretPass");
    expect(logged).not.toContain("eyJhbGciOi");
    expect(logged).not.toContain("my secret pass");
    expect(logged).not.toContain("tok_abc");
    expect(logged).not.toContain("quoted secret");
    expect(logged).toContain("[REDACTED]");
  });
});
