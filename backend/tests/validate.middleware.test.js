import { describe, test, expect, vi } from "vitest";
import { body } from "express-validator";
import { validate, createValidateMiddleware } from "../src/middleware/validate.middleware.js";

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

describe("validate middleware", () => {
  test("preserves 400 response shape and logs only failing field names in non-test env", async () => {
    const logger = { warn: vi.fn(), error: vi.fn() };
    const middleware = createValidateMiddleware({ logger, nodeEnv: "development" });

    const req = {
      method: "POST",
      baseUrl: "/api/auth",
      path: "/register",
      body: { title: "", password: "superSecretValue999" },
    };

    await body("title").notEmpty().withMessage("Title is required").run(req);
    await body("password")
      .isLength({ min: 100 })
      .withMessage("Password too short")
      .run(req);

    const res = createMockRes();
    const next = vi.fn();

    middleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe("Validation failed");
    expect(Array.isArray(res.body.errors)).toBe(true);
    expect(res.body.errors).toHaveLength(2);

    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    const logged = logger.warn.mock.calls[0][0];
    expect(logged).toBe(
      "[HTTP 400] POST /api/auth/register — Validation failed (fields: title, password)"
    );
    expect(logged).not.toContain("superSecretValue999");
  });

  test("suppresses validation warning logs in test env by default", async () => {
    const req = {
      method: "POST",
      baseUrl: "/api/bootcamps",
      path: "/",
      body: {},
    };
    await body("title").notEmpty().run(req);

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = createMockRes();
    const next = vi.fn();

    validate(req, res, next);
    const callCount = warnSpy.mock.calls.length;
    warnSpy.mockRestore();

    expect(res.statusCode).toBe(400);
    expect(callCount).toBe(0);
  });
});
