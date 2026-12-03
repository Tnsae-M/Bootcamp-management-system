import { describe, test, expect, vi } from "vitest";
import {
  resolveVisibleBootcampIds,
  applyBootcampScopeToFilters,
} from "../src/utils/scopeVisibility.js";
import * as sessionService from "../src/modules/sessions/session.service.js";
import * as taskService from "../src/modules/tasks/task.service.js";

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
});
