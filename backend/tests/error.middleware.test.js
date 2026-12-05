import { describe, test, expect, vi } from "vitest";
import errorMiddleware from "../src/middleware/error.middleware.js";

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
