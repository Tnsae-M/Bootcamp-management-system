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
