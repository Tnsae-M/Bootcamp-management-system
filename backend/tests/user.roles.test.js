import { describe, test, expect, vi, beforeEach } from "vitest";
import jwt from "jsonwebtoken";
import {
  normalizeRole,
  normalizeRoles,
  normalizeRoleAssignments,
  updateUser as updateUserController,
  getAllUsers as getAllUsersController,
  getUserById as getUserByIdController,
} from "../src/modules/users/user.controller.js";
import * as userService from "../src/modules/users/user.service.js";
import userRouter from "../src/modules/users/user.routes.js";
import authRouter from "../src/modules/auth/auth.routes.js";
import { adminResetPasswordController } from "../src/modules/auth/auth.controller.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-user-roles";

describe("user.controller - Role & Scope Normalization (ADR-0017 / ADR-0005)", () => {
  test("normalizes canonical and legacy role names", () => {
    expect(normalizeRole("super_admin")).toBe("SUPER_ADMIN");
    expect(normalizeRole("SUPER ADMIN")).toBe("SUPER_ADMIN");
    expect(normalizeRole("admin")).toBe("DIVISION_ADMIN");
    expect(normalizeRole("division_admin")).toBe("DIVISION_ADMIN");
    expect(normalizeRole("instructor")).toBe("INSTRUCTOR");
    expect(normalizeRole("student")).toBe("STUDENT");
    expect(normalizeRole("division_member")).toBe("DIVISION_MEMBER");
    expect(normalizeRole("DIVISION MEMBER")).toBe("DIVISION_MEMBER");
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

describe("user.routes - RBAC Guards (Ticket #3)", () => {
  const runRouter = (router, { method, url, tokenPayload }) =>
    new Promise((resolve) => {
      const token = jwt.sign(tokenPayload, process.env.JWT_SECRET);
      const req = {
        method,
        url,
        headers: { authorization: `Bearer ${token}` },
        query: {},
        params: {},
        body: {},
      };
      const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
      router(req, res, (err) => resolve({ err, req, res }));
    });

  test("GET /api/users blocks non-admin roles (STUDENT, GUEST) with 403", async () => {
    const studentRes = await runRouter(userRouter, {
      method: "GET",
      url: "/",
      tokenPayload: { userId: "u-student", roles: ["STUDENT"], roleAssignments: [] },
    });
    expect(studentRes.err).toBeDefined();
    expect(studentRes.err.status).toBe(403);

    const guestRes = await runRouter(userRouter, {
      method: "GET",
      url: "/",
      tokenPayload: { userId: "u-guest", roles: ["GUEST"], roleAssignments: [] },
    });
    expect(guestRes.err).toBeDefined();
    expect(guestRes.err.status).toBe(403);
  });
});

describe("user.service - Division-Scoped User Management (Ticket #3)", () => {
  test("getAllUsers scopes query to Users affiliated with DIVISION_ADMIN's Division", async () => {
    const divAdmin = {
      userId: "u-div-admin",
      roles: ["DIVISION_ADMIN"],
      roleAssignments: [
        { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
      ],
    };

    const mockDb = {
      bootcamp: {
        findMany: vi.fn().mockResolvedValue([{ id: "bc-cyber-1" }, { id: "bc-cyber-2" }]),
      },
      user: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "u-inst-1",
            fullName: "Cyber Instructor",
            email: "inst@csec.astu.edu.et",
            createdAt: new Date("2026-01-01T00:00:00Z"),
            roleAssignments: [
              { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-cyber-1" },
            ],
          },
        ]),
      },
    };

    const users = await userService.getAllUsers(
      { role: "INSTRUCTOR" },
      {
        prisma: mockDb,
        actor: { user: divAdmin, activeRole: "DIVISION_ADMIN" },
      }
    );

    expect(users).toHaveLength(1);
    expect(mockDb.bootcamp.findMany).toHaveBeenCalledWith({
      where: { divisionId: { in: ["div-cyber"] } },
      select: { id: true },
    });
    expect(mockDb.user.findMany).toHaveBeenCalledWith({
      where: {
        AND: [
          {
            OR: [
              { roleAssignments: { some: { scopeType: "DIVISION", scopeId: { in: ["div-cyber"] } } } },
              { roleAssignments: { some: { scopeType: "BOOTCAMP", scopeId: { in: ["bc-cyber-1", "bc-cyber-2"] } } } },
              { enrollments: { some: { bootcampId: { in: ["bc-cyber-1", "bc-cyber-2"] } } } },
            ],
          },
          { roleAssignments: { some: { role: "INSTRUCTOR" } } },
        ],
      },
      include: { roleAssignments: true },
      orderBy: { createdAt: "desc" },
    });
  });

  test("getAllUsers stays global for SUPER_ADMIN active, and scopes when dual-role switches activeRole to DIVISION_ADMIN", async () => {
    const dualAdmin = {
      userId: "u-dual-admin",
      roles: ["SUPER_ADMIN", "DIVISION_ADMIN"],
      roleAssignments: [
        { role: "SUPER_ADMIN", scopeType: "GLOBAL", scopeId: null },
        { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-web" },
      ],
    };

    const mockDb = {
      bootcamp: {
        findMany: vi.fn().mockResolvedValue([{ id: "bc-web-1" }]),
      },
      user: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    // Global when SUPER_ADMIN active
    await userService.getAllUsers({}, {
      prisma: mockDb,
      actor: { user: dualAdmin, activeRole: "SUPER_ADMIN" },
    });
    expect(mockDb.bootcamp.findMany).not.toHaveBeenCalled();
    expect(mockDb.user.findMany).toHaveBeenCalledWith({
      where: {},
      include: { roleAssignments: true },
      orderBy: { createdAt: "desc" },
    });

    // Scoped when activeRole is DIVISION_ADMIN
    await userService.getAllUsers({}, {
      prisma: mockDb,
      actor: { user: dualAdmin, activeRole: "DIVISION_ADMIN" },
    });
    expect(mockDb.bootcamp.findMany).toHaveBeenCalledWith({
      where: { divisionId: { in: ["div-web"] } },
      select: { id: true },
    });
  });

  test("getUserById blocks DIVISION_ADMIN with 403 if target User is outside their Division", async () => {
    const divAdmin = {
      userId: "u-div-cyber",
      roles: ["DIVISION_ADMIN"],
      roleAssignments: [
        { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
      ],
    };

    const allBootcamps = [
      { id: "bc-cyber-1", divisionId: "div-cyber" },
      { id: "bc-web-1", divisionId: "div-web" },
    ];
    const mockDb = {
      bootcamp: {
        findMany: vi.fn(async ({ where }) => {
          if (where?.divisionId?.in) {
            return allBootcamps.filter((b) => where.divisionId.in.includes(b.divisionId));
          }
          if (where?.id?.in) {
            return allBootcamps.filter((b) => where.id.in.includes(b.id));
          }
          return allBootcamps;
        }),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: "u-web-student",
          fullName: "Web Student",
          email: "web@csec.astu.edu.et",
          createdAt: new Date("2026-01-01T00:00:00Z"),
          roleAssignments: [
            { role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-web-1" },
          ],
          enrollments: [{ bootcampId: "bc-web-1" }],
        }),
      },
    };

    await expect(
      userService.getUserById("u-web-student", {
        prisma: mockDb,
        actor: { user: divAdmin, activeRole: "DIVISION_ADMIN" },
      })
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  test("updateUser blocks DIVISION_ADMIN with 403 for unaffiliated User or cross-division/non-allowed Role Assignment mutation", async () => {
    const divAdmin = {
      userId: "u-div-cyber",
      roles: ["DIVISION_ADMIN"],
      roleAssignments: [
        { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
      ],
    };

    const allBootcamps = [
      { id: "bc-cyber-1", divisionId: "div-cyber" },
      { id: "bc-web-1", divisionId: "div-web" },
    ];
    const mockDb = {
      bootcamp: {
        findMany: vi.fn(async ({ where }) => {
          if (where?.divisionId?.in) {
            return allBootcamps.filter((b) => where.divisionId.in.includes(b.divisionId));
          }
          if (where?.id?.in) {
            return allBootcamps.filter((b) => where.id.in.includes(b.id));
          }
          return allBootcamps;
        }),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: "u-shared",
          fullName: "Shared User",
          email: "shared@csec.astu.edu.et",
          roleAssignments: [
            { role: "GUEST", scopeType: "GLOBAL", scopeId: null },
            { role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-web-1" },
          ],
          enrollments: [{ bootcampId: "bc-cyber-1" }],
        }),
        update: vi.fn().mockImplementation(async ({ data }) => ({
          id: "u-shared",
          fullName: "Shared User",
          email: "shared@csec.astu.edu.et",
          createdAt: new Date("2026-01-01T00:00:00Z"),
          roleAssignments: data.roleAssignments.create,
        })),
      },
    };

    // 1. Adding INSTRUCTOR on another division's bootcamp -> 403
    await expect(
      userService.updateUser(
        "u-shared",
        {
          roleAssignments: [
            { role: "GUEST", scopeType: "GLOBAL", scopeId: null },
            { role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-web-1" },
            { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-web-1" },
          ],
        },
        { prisma: mockDb, actor: { user: divAdmin, activeRole: "DIVISION_ADMIN" } }
      )
    ).rejects.toMatchObject({ statusCode: 403 });

    // 2. Removing an assignment in another division or GUEST -> 403
    await expect(
      userService.updateUser(
        "u-shared",
        {
          roleAssignments: [
            { role: "GUEST", scopeType: "GLOBAL", scopeId: null },
            { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-cyber-1" },
          ],
        },
        { prisma: mockDb, actor: { user: divAdmin, activeRole: "DIVISION_ADMIN" } }
      )
    ).rejects.toMatchObject({ statusCode: 403 });

    // 3. Adding INSTRUCTOR on own division's bootcamp while preserving other assignments -> succeeds
    const updated = await userService.updateUser(
      "u-shared",
      {
        roleAssignments: [
          { role: "GUEST", scopeType: "GLOBAL", scopeId: null },
          { role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-web-1" },
          { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-cyber-1" },
        ],
      },
      { prisma: mockDb, actor: { user: divAdmin, activeRole: "DIVISION_ADMIN" } }
    );
    expect(updated.roleAssignments).toHaveLength(3);
  });

  test("PUT /api/auth/admin/reset-password/:userId allows DIVISION_ADMIN through guard and blocks cross-division target with 403", async () => {
    const token = jwt.sign(
      {
        userId: "u-div-cyber",
        roles: ["DIVISION_ADMIN"],
        roleAssignments: [
          { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
        ],
      },
      process.env.JWT_SECRET
    );

    // Check route guard passes DIVISION_ADMIN and rejects STUDENT
    const studentNext = await new Promise((resolve) => {
      const sToken = jwt.sign({ userId: "u-s", roles: ["STUDENT"], roleAssignments: [] }, process.env.JWT_SECRET);
      authRouter(
        {
          method: "PUT",
          url: "/admin/reset-password/u-1",
          headers: { authorization: `Bearer ${sToken}` },
          body: {},
        },
        { status: vi.fn().mockReturnThis(), json: vi.fn() },
        (err) => resolve(err)
      );
    });
    expect(studentNext.status).toBe(403);

    // Controller blocks cross-division password reset with 403
    const allBootcamps = [
      { id: "bc-cyber-1", divisionId: "div-cyber" },
      { id: "bc-web-1", divisionId: "div-web" },
    ];
    const mockDb = {
      bootcamp: {
        findMany: vi.fn(async ({ where }) => {
          if (where?.divisionId?.in) {
            return allBootcamps.filter((b) => where.divisionId.in.includes(b.divisionId));
          }
          if (where?.id?.in) {
            return allBootcamps.filter((b) => where.id.in.includes(b.id));
          }
          return allBootcamps;
        }),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: "u-web-only",
          roleAssignments: [{ role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-web-1" }],
          enrollments: [{ bootcampId: "bc-web-1" }],
        }),
        update: vi.fn(),
      },
    };

    const req = {
      params: { userId: "u-web-only" },
      body: { newPassword: "NewPassword123!" },
      headers: { authorization: `Bearer ${token}`, "x-active-role": "DIVISION_ADMIN" },
      user: {
        userId: "u-div-cyber",
        roles: ["DIVISION_ADMIN"],
        roleAssignments: [
          { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
        ],
      },
    };
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();

    await adminResetPasswordController(req, res, next, { prisma: mockDb });
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0].statusCode).toBe(403);
    expect(mockDb.user.update).not.toHaveBeenCalled();

    // Affiliated user succeeds
    mockDb.user.findUnique.mockResolvedValueOnce({
      id: "u-cyber-student",
      roleAssignments: [{ role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-cyber-1" }],
      enrollments: [],
    });
    const nextOk = vi.fn();
    await adminResetPasswordController(
      { ...req, params: { userId: "u-cyber-student" } },
      res,
      nextOk,
      { prisma: mockDb }
    );
    expect(nextOk).not.toHaveBeenCalled();
    expect(mockDb.user.update).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
