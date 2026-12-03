import { describe, test, expect, vi, beforeEach } from "vitest";
import {
  normalizeRole,
  normalizeRoles,
  normalizeRoleAssignments,
  updateUser as updateUserController,
} from "../src/modules/users/user.controller.js";
import * as userService from "../src/modules/users/user.service.js";

describe("user.controller - Role & Scope Normalization (ADR-0017 / ADR-0005)", () => {
  test("normalizes canonical and legacy role names", () => {
    expect(normalizeRole("super_admin")).toBe("SUPER_ADMIN");
    expect(normalizeRole("SUPER ADMIN")).toBe("SUPER_ADMIN");
    expect(normalizeRole("admin")).toBe("DIVISION_ADMIN");
    expect(normalizeRole("division_admin")).toBe("DIVISION_ADMIN");
    expect(normalizeRole("instructor")).toBe("INSTRUCTOR");
    expect(normalizeRole("student")).toBe("STUDENT");
    expect(normalizeRole("guest")).toBe("GUEST");
    expect(normalizeRole("unknown_role")).toBeNull();

    expect(normalizeRoles(["super admin", "instructor", "GUEST"])).toEqual([
      "SUPER_ADMIN",
      "INSTRUCTOR",
      "GUEST",
    ]);
  });

  test("validates ADR-0005 scopes in normalizeRoleAssignments", () => {
    const normalized = normalizeRoleAssignments([
      { role: "SUPER_ADMIN", scopeType: "BOOTCAMP", scopeId: "ignored" },
      { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-1" },
      { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-1" },
      { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-1" }, // duplicate
    ]);

    expect(normalized).toEqual([
      { role: "SUPER_ADMIN", scopeType: "GLOBAL", scopeId: null },
      { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-1" },
      { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-1" },
    ]);
  });

  test("rejects DIVISION_ADMIN or INSTRUCTOR without target scopeId (400)", () => {
    expect(() =>
      normalizeRoleAssignments([{ role: "DIVISION_ADMIN", scopeType: "DIVISION" }])
    ).toThrow("DIVISION_ADMIN requires a target division (scopeId)");

    expect(() =>
      normalizeRoleAssignments([{ role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "" }])
    ).toThrow("INSTRUCTOR requires a target bootcamp (scopeId)");
  });

  test("blocks non-SUPER_ADMIN from assigning SUPER_ADMIN or DIVISION_ADMIN (403)", async () => {
    const req = {
      params: { id: "u-target" },
      user: { roles: ["DIVISION_ADMIN"] },
      body: {
        roleAssignments: [
          { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-1" },
        ],
      },
    };
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();

    await updateUserController(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(403);
  });
});

describe("user.service - updateUser Role Assignment Persistence (ADR-0017)", () => {
  let mockDb;

  beforeEach(() => {
    mockDb = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: "u-1",
          fullName: "Abebe Bikila",
          email: "abebe@csec.astu.edu.et",
          roleAssignments: [{ role: "GUEST", scopeType: "GLOBAL", scopeId: null }],
        }),
        update: vi.fn().mockImplementation(async ({ data }) => ({
          id: "u-1",
          fullName: data.fullName || "Abebe Bikila",
          email: "abebe@csec.astu.edu.et",
          universityId: null,
          department: null,
          telegramUsername: null,
          isEmailVerified: true,
          createdAt: new Date("2026-01-01T00:00:00Z"),
          roleAssignments: data.roleAssignments.create,
        })),
      },
      division: {
        findMany: vi.fn().mockResolvedValue([{ id: "div-cyber" }]),
      },
      bootcamp: {
        findMany: vi.fn().mockResolvedValue([{ id: "bc-cyber-2026" }]),
      },
    };
  });

  test("persists scoped roleAssignments to UserRoleAssignment and returns updated roles", async () => {
    const updated = await userService.updateUser(
      "u-1",
      {
        roleAssignments: [
          { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-cyber-2026" },
          { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
        ],
      },
      { prisma: mockDb }
    );

    expect(mockDb.bootcamp.findMany).toHaveBeenCalledWith({
      where: { id: { in: ["bc-cyber-2026"] } },
      select: { id: true },
    });
    expect(mockDb.division.findMany).toHaveBeenCalledWith({
      where: { id: { in: ["div-cyber"] } },
      select: { id: true },
    });
    expect(mockDb.user.update).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: {
        roleAssignments: {
          deleteMany: {},
          create: [
            { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-cyber-2026" },
            { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
          ],
        },
      },
      include: { roleAssignments: true },
    });
    expect(updated.roles).toEqual(["INSTRUCTOR", "DIVISION_ADMIN"]);
    expect(updated.roleAssignments).toHaveLength(2);
  });

  test("throws 404 when target bootcamp scopeId does not exist", async () => {
    mockDb.bootcamp.findMany.mockResolvedValueOnce([]);

    await expect(
      userService.updateUser(
        "u-1",
        {
          roleAssignments: [
            { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "missing-bc" },
          ],
        },
        { prisma: mockDb }
      )
    ).rejects.toThrow("One or more target bootcamps do not exist");
  });
});
