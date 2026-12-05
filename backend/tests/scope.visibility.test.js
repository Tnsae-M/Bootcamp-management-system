import { describe, test, expect, vi } from "vitest";
import jwt from "jsonwebtoken";
import {
  resolveVisibleBootcampIds,
  applyBootcampScopeToFilters,
  resolveAdminDivisionScope,
} from "../src/utils/scopeVisibility.js";
import * as sessionService from "../src/modules/sessions/session.service.js";
import * as taskService from "../src/modules/tasks/task.service.js";
import * as reportService from "../src/modules/reports/report.service.js";
import * as bootcampService from "../src/modules/bootcamps/bootcamp.service.js";
import * as enrollmentService from "../src/modules/enrollments/enrollment.service.js";
import bootcampRouter from "../src/modules/bootcamps/bootcamp.route.js";
import enrollmentRouter from "../src/modules/enrollments/enrollment.routes.js";
import reportRouter from "../src/modules/reports/report.route.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-scope-vis";

describe("scopeVisibility & Instructor Scoping (ADR-0017)", () => {
  test("SUPER_ADMIN has global visibility (null) unless switched to narrower activeRole", async () => {
    const superAdmin = {
      userId: "u-super",
      roles: ["SUPER_ADMIN"],
      roleAssignments: [{ role: "SUPER_ADMIN", scopeType: "GLOBAL", scopeId: null }],
    };

    expect(await resolveVisibleBootcampIds(superAdmin)).toBeNull();
    expect(applyBootcampScopeToFilters({ status: "APPROVED" }, null)).toEqual({
      where: { status: "APPROVED" },
      empty: false,
    });
  });

  test("INSTRUCTOR only sees sessions and tasks for assigned bootcamps", async () => {
    const instructor = {
      userId: "u-inst-cyber",
      roles: ["INSTRUCTOR"],
      roleAssignments: [
        { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-cyber-2026" },
      ],
    };

    const mockDb = {
      session: {
        findMany: vi.fn().mockResolvedValue([{ id: "sess-1", bootcampId: "bc-cyber-2026" }]),
      },
      task: {
        findMany: vi.fn().mockResolvedValue([{ id: "task-1", bootcampId: "bc-cyber-2026" }]),
      },
    };

    const sessions = await sessionService.getSessions({}, { user: instructor, db: mockDb });
    expect(sessions).toHaveLength(1);
    expect(mockDb.session.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { bootcampId: { in: ["bc-cyber-2026"] } },
      })
    );

    const tasks = await taskService.getTasks({}, { user: instructor, db: mockDb });
    expect(tasks).toHaveLength(1);
    expect(mockDb.task.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { bootcampId: { in: ["bc-cyber-2026"] } },
      })
    );

    // Querying an unassigned bootcamp explicitly returns [] without leaking records
    mockDb.session.findMany.mockClear();
    const unauthorized = await sessionService.getSessions(
      { bootcampId: "bc-web-2026" },
      { user: instructor, db: mockDb }
    );
    expect(unauthorized).toEqual([]);
    expect(mockDb.session.findMany).not.toHaveBeenCalled();
  });

  test("multi-role user with activeRole=INSTRUCTOR is strictly scoped to INSTRUCTOR assignments", async () => {
    const dualUser = {
      userId: "u-dual",
      roles: ["INSTRUCTOR", "STUDENT"],
      roleAssignments: [
        { role: "INSTRUCTOR", scopeType: "BOOTCAMP", scopeId: "bc-cyber-2026" },
        { role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-web-2026" },
      ],
    };

    const visibleAsInstructor = await resolveVisibleBootcampIds(dualUser, {
      activeRole: "INSTRUCTOR",
    });
    expect(visibleAsInstructor).toEqual(["bc-cyber-2026"]);
  });

  test("DIVISION_ADMIN sees bootcamps belonging to their assigned division", async () => {
    const divAdmin = {
      userId: "u-div",
      roles: ["DIVISION_ADMIN"],
      roleAssignments: [
        { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
      ],
    };

    const mockDb = {
      bootcamp: {
        findMany: vi.fn().mockResolvedValue([{ id: "bc-cyber-2026" }, { id: "bc-cyber-2025" }]),
      },
    };

    const visible = await resolveVisibleBootcampIds(divAdmin, { db: mockDb });
    expect(visible).toEqual(["bc-cyber-2026", "bc-cyber-2025"]);
  });

  test("STUDENT active visibility excludes COMPLETED and ARCHIVED bootcamps (Issue 4.5)", async () => {
    const student = {
      userId: "u-stu-active",
      roles: ["STUDENT"],
      roleAssignments: [
        { role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-active" },
        { role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-archived" },
        { role: "STUDENT", scopeType: "BOOTCAMP", scopeId: "bc-completed" },
      ],
    };

    const mockDb = {
      bootcamp: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ id: "bc-archived" }, { id: "bc-completed" }]),
      },
      enrollment: {
        findMany: vi.fn().mockResolvedValue([{ bootcampId: "bc-enrolled-active" }]),
      },
    };

    const visible = await resolveVisibleBootcampIds(student, {
      activeRole: "STUDENT",
      db: mockDb,
    });

    expect(visible).toEqual(["bc-active", "bc-enrolled-active"]);
    expect(mockDb.enrollment.findMany).toHaveBeenCalledWith({
      where: {
        userId: "u-stu-active",
        status: { in: ["STUDENT", "INDUCTED"] },
        bootcamp: { status: { notIn: ["COMPLETED", "ARCHIVED"] } },
      },
      select: { bootcampId: true },
    });
    expect(mockDb.bootcamp.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["bc-active", "bc-archived", "bc-completed"] },
        status: { in: ["COMPLETED", "ARCHIVED"] },
      },
      select: { id: true },
    });
  });
});

describe("report.service & report.route - Scoped Division Analytics (Ticket #3)", () => {
  test("GET /api/reports/analytics rejects STUDENT with 403 and allows DIVISION_ADMIN past roleGuard", async () => {
    const runReportRoute = (tokenPayload) =>
      new Promise((resolve) => {
        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET);
        const req = {
          method: "GET",
          url: "/analytics",
          headers: { authorization: `Bearer ${token}` },
          query: {},
          params: {},
          body: {},
        };
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
        reportRouter(req, res, (err) => resolve({ err, req, res }));
      });

    const studentAttempt = await runReportRoute({
      userId: "u-student",
      roles: ["STUDENT"],
      roleAssignments: [],
    });
    expect(studentAttempt.err).toBeDefined();
    expect(studentAttempt.err.status).toBe(403);

    // Check DIVISION_ADMIN passes roleGuard on /analytics (no 403 from route guard)
    const analyticsLayer = reportRouter.stack.find(
      (l) => l.route?.path === "/analytics"
    );
    expect(analyticsLayer).toBeDefined();
    const guardFns = analyticsLayer.route.stack.slice(0, -1).map((s) => s.handle);
    const token = jwt.sign(
      {
        userId: "u-div",
        roles: ["DIVISION_ADMIN"],
        roleAssignments: [
          { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
        ],
      },
      process.env.JWT_SECRET
    );
    const req = { headers: { authorization: `Bearer ${token}` } };
    for (const fn of guardFns) {
      const err = await new Promise((resolve) => fn(req, {}, (e) => resolve(e)));
      expect(err).toBeUndefined();
    }
  });

  test("getAnalytics scopes queries and computes live metrics for DIVISION_ADMIN vs global SUPER_ADMIN", async () => {
    const divAdmin = {
      userId: "u-div",
      roles: ["DIVISION_ADMIN"],
      roleAssignments: [
        { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
      ],
    };

    const mockDb = {
      bootcamp: {
        findMany: vi.fn().mockResolvedValue([{ id: "bc-cyber-1" }]),
      },
      attendanceRecord: {
        count: vi
          .fn()
          // 1st call: recentAttendanceCount
          .mockResolvedValueOnce(12)
          // 2nd call: totalAttendanceCount
          .mockResolvedValueOnce(20)
          // 3rd call: attendedCount (PRESENT/LATE/EXCUSED)
          .mockResolvedValueOnce(17),
      },
      task: {
        count: vi.fn().mockResolvedValue(4),
      },
      userRoleAssignment: {
        count: vi.fn().mockResolvedValue(10),
      },
      submission: {
        count: vi.fn().mockResolvedValue(32),
        findMany: vi.fn().mockResolvedValue([]),
      },
      inductionDecision: {
        findMany: vi.fn().mockResolvedValue([
          { decision: "INDUCTED", computedScoreAtDecision: 88 },
          { decision: "INDUCTED", computedScoreAtDecision: 79 },
          { decision: "NOT_INDUCTED", computedScoreAtDecision: 62 },
          { decision: "NOT_INDUCTED", computedScoreAtDecision: 70 },
        ]),
      },
    };

    const divAnalytics = await reportService.getAnalytics({
      user: divAdmin,
      activeRole: "DIVISION_ADMIN",
      db: mockDb,
    });

    expect(mockDb.bootcamp.findMany).toHaveBeenCalledWith({
      where: { divisionId: { in: ["div-cyber"] } },
      select: { id: true },
    });
    expect(mockDb.task.count).toHaveBeenCalledWith({
      where: { bootcampId: { in: ["bc-cyber-1"] } },
    });
    expect(mockDb.userRoleAssignment.count).toHaveBeenCalledWith({
      where: {
        role: "STUDENT",
        scopeType: "BOOTCAMP",
        scopeId: { in: ["bc-cyber-1"] },
      },
    });
    expect(mockDb.submission.count).toHaveBeenCalledWith({
      where: { task: { bootcampId: { in: ["bc-cyber-1"] } } },
    });
    expect(divAnalytics).toMatchObject({
      scope: "DIVISION",
      recentAttendanceCount: 12,
      attendanceRate: 85,
      totalTasks: 4,
      totalStudents: 10,
      totalSubmissions: 32,
      submissionRate: 80,
      inductionReadinessRate: 50,
    });

    // SUPER_ADMIN remains global
    const superAdmin = {
      userId: "u-super",
      roles: ["SUPER_ADMIN"],
      roleAssignments: [{ role: "SUPER_ADMIN", scopeType: "GLOBAL", scopeId: null }],
    };
    const globalDb = {
      bootcamp: { findMany: vi.fn() },
      attendanceRecord: {
        count: vi
          .fn()
          .mockResolvedValueOnce(5)
          .mockResolvedValueOnce(10)
          .mockResolvedValueOnce(9),
      },
      task: { count: vi.fn().mockResolvedValue(2) },
      userRoleAssignment: { count: vi.fn().mockResolvedValue(5) },
      submission: {
        count: vi.fn().mockResolvedValue(10),
        findMany: vi.fn().mockResolvedValue([]),
      },
      inductionDecision: { findMany: vi.fn().mockResolvedValue([]) },
    };

    const globalAnalytics = await reportService.getAnalytics({
      user: superAdmin,
      activeRole: "SUPER_ADMIN",
      db: globalDb,
    });
    expect(globalDb.bootcamp.findMany).not.toHaveBeenCalled();
    expect(globalAnalytics).toMatchObject({
      scope: "GLOBAL",
      attendanceRate: 90,
      submissionRate: 100,
      inductionReadinessRate: 0,
    });
  });

  test("getAnalytics returns zeros cleanly when DIVISION_ADMIN division has no bootcamps", async () => {
    const divAdmin = {
      userId: "u-div-empty",
      roles: ["DIVISION_ADMIN"],
      roleAssignments: [
        { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-empty" },
      ],
    };

    const emptyDb = {
      bootcamp: { findMany: vi.fn().mockResolvedValue([]) },
    };

    const result = await reportService.getAnalytics({
      user: divAdmin,
      activeRole: "DIVISION_ADMIN",
      db: emptyDb,
    });

    expect(result).toEqual({
      scope: "DIVISION",
      recentAttendanceCount: 0,
      attendanceRate: 0,
      totalTasks: 0,
      totalStudents: 0,
      totalSubmissions: 0,
      submissionRate: 0,
      inductionReadinessRate: 0,
    });
  });
});

describe("bootcamp.service & bootcamp.route - Managed Bootcamp Scoping (Ticket #7)", () => {
  test("GET /api/bootcamps allows public unauthenticated access without scope=managed, but requires auth (401) when scope=managed", async () => {
    const getLayer = bootcampRouter.stack.find(
      (l) => l.route?.path === "/" && l.route.methods.get
    );
    expect(getLayer).toBeDefined();
    const middlewares = getLayer.route.stack.slice(0, -1).map((s) => s.handle);

    // Public unauthenticated request passes middleware without error
    const publicReq = { headers: {}, query: {} };
    for (const fn of middlewares) {
      const err = await new Promise((resolve) => fn(publicReq, {}, (e) => resolve(e)));
      expect(err).toBeUndefined();
    }

    // Managed scope without token fails with 401
    const managedAnonReq = { headers: {}, query: { scope: "managed" } };
    let managedErr;
    for (const fn of middlewares) {
      managedErr = await new Promise((resolve) => fn(managedAnonReq, {}, (e) => resolve(e)));
      if (managedErr) break;
    }
    expect(managedErr).toBeDefined();
    expect(managedErr.status).toBe(401);
  });

  test("bootcampService.getBootcamps with scope=managed filters by DIVISION_ADMIN divisionId and blocks cross-division query", async () => {
    const dualAdmin = {
      userId: "u-dual",
      roles: ["SUPER_ADMIN", "DIVISION_ADMIN"],
      roleAssignments: [
        { role: "SUPER_ADMIN", scopeType: "GLOBAL", scopeId: null },
        { role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" },
      ],
    };

    const mockDb = {
      bootcamp: {
        findMany: vi.fn().mockResolvedValue([{ id: "bc-cyber-1", divisionId: "div-cyber" }]),
      },
    };

    // When activeRole is DIVISION_ADMIN, scope=managed filters to div-cyber
    const divResult = await bootcampService.getBootcamps(
      {},
      { scope: "managed", user: dualAdmin, activeRole: "DIVISION_ADMIN", db: mockDb }
    );
    expect(divResult).toHaveLength(1);
    expect(mockDb.bootcamp.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { divisionId: { in: ["div-cyber"] } },
      })
    );

    // Querying another division explicitly while scope=managed returns [] without querying
    mockDb.bootcamp.findMany.mockClear();
    const crossDiv = await bootcampService.getBootcamps(
      { divisionId: "div-web" },
      { scope: "managed", user: dualAdmin, activeRole: "DIVISION_ADMIN", db: mockDb }
    );
    expect(crossDiv).toEqual([]);
    expect(mockDb.bootcamp.findMany).not.toHaveBeenCalled();

    // When activeRole is SUPER_ADMIN, scope=managed returns global bootcamps
    await bootcampService.getBootcamps(
      {},
      { scope: "managed", user: dualAdmin, activeRole: "SUPER_ADMIN", db: mockDb }
    );
    expect(mockDb.bootcamp.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
      })
    );
  });
});

describe("enrollment.service & enrollment.routes - Division Enrollments (Ticket #7)", () => {
  test("GET /api/enrollments/division/:divisionId enforces auth, roleGuard, and DIVISION scopeGuard", async () => {
    const divLayer = enrollmentRouter.stack.find(
      (l) => l.route?.path === "/division/:divisionId" && l.route.methods.get
    );
    expect(divLayer).toBeDefined();
    const guards = divLayer.route.stack.slice(0, -1).map((s) => s.handle);

    const runGuards = async (req) => {
      for (const fn of guards) {
        const err = await new Promise((resolve) => fn(req, {}, (e) => resolve(e)));
        if (err) return err;
      }
      return undefined;
    };

    // Student blocked with 403
    const studentToken = jwt.sign(
      { userId: "u-stu", roles: ["STUDENT"], roleAssignments: [] },
      process.env.JWT_SECRET
    );
    const stuErr = await runGuards({
      headers: { authorization: `Bearer ${studentToken}` },
      params: { divisionId: "div-cyber" },
    });
    expect(stuErr).toBeDefined();
    expect(stuErr.status).toBe(403);

    // Cross-division DIVISION_ADMIN blocked with 403
    const divAdminToken = jwt.sign(
      {
        userId: "u-div",
        roles: ["DIVISION_ADMIN"],
        roleAssignments: [{ role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: "div-cyber" }],
      },
      process.env.JWT_SECRET
    );
    const crossErr = await runGuards({
      headers: { authorization: `Bearer ${divAdminToken}` },
      params: { divisionId: "div-web" },
    });
    expect(crossErr).toBeDefined();
    expect(crossErr.status).toBe(403);

    // Same-division DIVISION_ADMIN passes all guards
    const okErr = await runGuards({
      headers: { authorization: `Bearer ${divAdminToken}` },
      params: { divisionId: "div-cyber" },
    });
    expect(okErr).toBeUndefined();
  });

  test("enrollmentService.getDivisionEnrollments filters by divisionId and optional status", async () => {
    const mockDb = {
      enrollment: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "enr-1",
            status: "APPLICANT",
            bootcampId: "bc-cyber-1",
            user: { id: "u-1", fullName: "Sara" },
            bootcamp: { id: "bc-cyber-1", title: "Cyber 2026", divisionId: "div-cyber" },
          },
        ]),
      },
    };

    const result = await enrollmentService.getDivisionEnrollments("div-cyber", "APPLICANT", {
      prisma: mockDb,
    });
    expect(result).toHaveLength(1);
    expect(mockDb.enrollment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { bootcamp: { divisionId: "div-cyber" }, status: "APPLICANT" },
      })
    );

    await enrollmentService.getDivisionEnrollments("div-cyber", undefined, { prisma: mockDb });
    expect(mockDb.enrollment.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { bootcamp: { divisionId: "div-cyber" } },
      })
    );
  });
});
