import { describe, test, expect, vi, beforeEach } from "vitest";
import prisma from "../src/config/prisma.js";
import * as authService from "../src/modules/auth/auth.service.js";
import * as userService from "../src/modules/users/user.service.js";
import * as divisionService from "../src/modules/divisions/division.service.js";
import * as bootcampService from "../src/modules/bootcamps/bootcamp.service.js";
import * as sessionService from "../src/modules/sessions/session.service.js";
import { register as registerController } from "../src/modules/auth/auth.controller.js";
import { updateUser as updateUserController } from "../src/modules/users/user.controller.js";
import { createDivision as createDivisionController } from "../src/modules/divisions/division.controller.js";
import {
  createBootcamp as createBootcampController,
  updateStatus as updateStatusController,
  screenApplicant as screenApplicantController,
} from "../src/modules/bootcamps/bootcamp.controller.js";
import {
  propose as proposeSessionController,
  approve as approveSessionController,
  reject as rejectSessionController,
} from "../src/modules/sessions/session.controller.js";

vi.mock("../src/config/prisma.js", () => ({
  default: {
    auditLog: {
      create: vi.fn().mockResolvedValue({ id: "log-1" }),
      findMany: vi.fn().mockResolvedValue([]),
    },
  },
}));

const createMockRes = () => ({
  status: vi.fn().mockReturnThis(),
  json: vi.fn().mockReturnThis(),
  cookie: vi.fn().mockReturnThis(),
});

describe("AuditLog coverage across key lifecycle controllers (P0 #4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    prisma.auditLog.create.mockResolvedValue({ id: "log-1" });
  });

  test("logs USER_REGISTERED when a new user registers", async () => {
    vi.spyOn(authService, "registerGuest").mockResolvedValue({
      user: { id: "u-new-1", email: "guest@astu.edu.et", fullName: "Guest User", roles: ["GUEST"] },
      tokens: { accessToken: "a", refreshToken: "r" },
    });

    const req = { body: { fullName: "Guest User", email: "guest@astu.edu.et", password: "Password123!" } };
    const res = createMockRes();
    const next = vi.fn();

    await registerController(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorId: "u-new-1",
          action: "USER_REGISTERED",
          targetType: "USER",
          targetId: "u-new-1",
        }),
      })
    );
  });

  test("logs USER_UPDATED when an admin updates a user or changes roles", async () => {
    vi.spyOn(userService, "updateUser").mockResolvedValue({
      id: "u-target",
      email: "target@astu.edu.et",
      roles: ["INSTRUCTOR"],
    });

    const req = {
      params: { id: "u-target" },
      user: { id: "u-super", roles: ["SUPER_ADMIN"] },
      headers: { "x-active-role": "SUPER_ADMIN" },
      body: {
        roleAssignments: [{ role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-1" }],
      },
    };
    const res = createMockRes();
    const next = vi.fn();

    await updateUserController(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorId: "u-super",
          action: "USER_UPDATED",
          targetType: "USER",
          targetId: "u-target",
        }),
      })
    );
  });

  test("logs DIVISION_CREATED when a super admin creates a division", async () => {
    vi.spyOn(divisionService, "createDivision").mockResolvedValue({
      id: "div-1",
      name: "Cybersecurity",
    });

    const req = {
      user: { id: "u-super", userId: "u-super" },
      body: { name: "Cybersecurity", slug: "cyber" },
    };
    const res = createMockRes();
    const next = vi.fn();

    await createDivisionController(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorId: "u-super",
          action: "DIVISION_CREATED",
          targetType: "DIVISION",
          targetId: "div-1",
        }),
      })
    );
  });

  test("logs BOOTCAMP_CREATED, BOOTCAMP_STATUS_CHANGED, and APPLICANT_SCREENED", async () => {
    vi.spyOn(bootcampService, "createBootcamp").mockResolvedValue({
      id: "bc-1",
      title: "Cyber 2026",
      divisionId: "div-1",
    });
    vi.spyOn(bootcampService, "updateBootcampStatus").mockResolvedValue({
      id: "bc-1",
      status: "OPEN",
    });
    vi.spyOn(bootcampService, "screenApplicantAction").mockResolvedValue({
      id: "enr-1",
      status: "STUDENT",
    });

    const next = vi.fn();
    await createBootcampController(
      { user: { id: "u-admin" }, params: {}, body: { divisionId: "div-1", title: "Cyber 2026", startDate: "2026-12-10", endDate: "2027-01-10" } },
      createMockRes(),
      next
    );
    await updateStatusController(
      { user: { id: "u-admin" }, params: { id: "bc-1" }, body: { status: "OPEN" } },
      createMockRes(),
      next
    );
    await screenApplicantController(
      { user: { id: "u-admin" }, params: { id: "bc-1" }, body: { enrollmentId: "enr-1", decision: "ACCEPT" } },
      createMockRes(),
      next
    );

    expect(next).not.toHaveBeenCalled();
    const actions = prisma.auditLog.create.mock.calls.map((c) => c[0].data.action);
    expect(actions).toEqual([
      "BOOTCAMP_CREATED",
      "BOOTCAMP_STATUS_CHANGED",
      "APPLICANT_SCREENED",
    ]);
  });

  test("logs SESSION_PROPOSED, SESSION_APPROVED, and SESSION_REJECTED", async () => {
    vi.spyOn(sessionService, "proposeSession").mockResolvedValue({ id: "sess-1", title: "OWASP Lab" });
    vi.spyOn(sessionService, "approveSession").mockResolvedValue({ id: "sess-1", status: "APPROVED" });
    vi.spyOn(sessionService, "rejectSession").mockResolvedValue({ id: "sess-1", status: "REJECTED" });

    const next = vi.fn();
    await proposeSessionController(
      { user: { id: "u-inst" }, body: { bootcampId: "bc-1", title: "OWASP Lab" } },
      createMockRes(),
      next
    );
    await approveSessionController(
      { user: { id: "u-admin" }, params: { id: "sess-1" } },
      createMockRes(),
      next
    );
    await rejectSessionController(
      { user: { id: "u-admin" }, params: { id: "sess-1" }, body: { rejectionNote: "Overlap" } },
      createMockRes(),
      next
    );

    expect(next).not.toHaveBeenCalled();
    const actions = prisma.auditLog.create.mock.calls.map((c) => c[0].data.action);
    expect(actions).toEqual([
      "SESSION_PROPOSED",
      "SESSION_APPROVED",
      "SESSION_REJECTED",
    ]);
  });
});
