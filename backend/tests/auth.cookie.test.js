import { describe, test, expect, vi } from "vitest";
import jwt from "jsonwebtoken";
import { refreshAccessToken } from "../src/modules/auth/auth.service.js";
import { getSession } from "../src/modules/auth/auth.controller.js";

const SECRET = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET || "fallback-secret";

describe("Hybrid Auth - Refresh Token Service", () => {
  test("issues new accessToken and preserves user.roles when valid refresh token is supplied", async () => {
    const mockUser = {
      id: "usr_mock_123",
      email: "test@astu.edu.et",
      roleAssignments: [{ role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "b-1" }],
    };

    const refreshToken = jwt.sign(
      { userId: mockUser.id, email: mockUser.email },
      SECRET,
      { expiresIn: "7d" }
    );

    const result = await refreshAccessToken(refreshToken, {
      db: [mockUser],
    });

    expect(result).toBeDefined();
    expect(result.accessToken).toBeDefined();
    expect(result.user.roles).toEqual(["STUDENT"]);
    const decoded = jwt.decode(result.accessToken);
    expect(decoded.userId).toBe(mockUser.id);
    expect(decoded.roles).toContain("STUDENT");
  });

  test("rejects missing refresh token with 401", async () => {
    await expect(refreshAccessToken(null)).rejects.toThrow("Refresh token required");
  });

  test("rejects malformed or expired refresh token with 401", async () => {
    await expect(refreshAccessToken("invalid.token.here")).rejects.toThrow("Invalid or expired refresh token");
  });
});

describe("Hybrid Auth - getSession Controller (Zero-401 Startup)", () => {
  test("returns 200 authenticated:false when no refreshToken cookie is present", async () => {
    const req = { cookies: {} };
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      clearCookie: vi.fn(),
    };

    await getSession(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: { authenticated: false, accessToken: null, user: null },
    });
  });

  test("clears invalid refreshToken cookie and returns 200 authenticated:false", async () => {
    const req = { cookies: { refreshToken: "bad.jwt.token" } };
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      clearCookie: vi.fn(),
    };

    await getSession(req, res);

    expect(res.clearCookie).toHaveBeenCalledWith(
      "refreshToken",
      expect.objectContaining({ httpOnly: true, sameSite: "lax" })
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: { authenticated: false, accessToken: null, user: null },
    });
  });
});

