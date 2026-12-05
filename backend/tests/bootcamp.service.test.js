import { describe, test, expect, vi } from "vitest";
import {
  validateBootcampDates,
  validateScoringWeights,
  transitionBootcampStatus,
  updateBootcampWeights,
  screenApplicant,
  screenApplicantAction,
  updateBootcamp,
  deleteBootcamp,
  BOOTCAMP_STATUSES
} from "../src/modules/bootcamps/bootcamp.service.js";
import { normalizeScreenPayload } from "../src/modules/bootcamps/bootcamp.controller.js";

describe("bootcamps.service - Date & Weight Validation", () => {
  test("validates startDate is before endDate (400 if invalid)", () => {
    const validStart = new Date(Date.now() + 100000).toISOString();
    const validEnd = new Date(Date.now() + 5000000).toISOString();
    expect(validateBootcampDates(validStart, validEnd)).toBe(true);

    expect(() => validateBootcampDates(validEnd, validStart)).toThrow(/Start date must be before end date/i);
    expect(() => validateBootcampDates(null, validEnd)).toThrow(/Start date and end date are required/i);
  });

  test("validates that scoring weights sum exactly to 100", () => {
    expect(
      validateScoringWeights({
        attendance: 20,
        individualTask: 30,
        groupMilestone: 35,
        peerReview: 15,
      })
    ).toBe(true);

    expect(() =>
      validateScoringWeights({
        attendance: 20,
        individualTask: 20,
        groupMilestone: 20,
        peerReview: 20,
      })
    ).toThrow(/Scoring weights must sum to 100/i);

    expect(() =>
      validateScoringWeights({
        attendance: -10,
        individualTask: 50,
        groupMilestone: 50,
        peerReview: 10,
      })
    ).toThrow(/Each scoring weight must be non-negative/i);
  });
});

describe("bootcamps.service - Status Transitions", () => {
  test("allows valid sequential transitions (DRAFT -> OPEN -> SCREENING -> ACTIVE -> COMPLETED -> ARCHIVED)", () => {
    const bootcamp = {
      id: "bc-1",
      status: "DRAFT",
      startDate: new Date(Date.now() + 10000).toISOString(),
      endDate: new Date(Date.now() + 500000).toISOString(),
      weights: { attendance: 20, individualTask: 30, groupMilestone: 30, peerReview: 20 },
    };

    const openBc = transitionBootcampStatus(bootcamp, "OPEN");
    expect(openBc.status).toBe("OPEN");

    const screeningBc = transitionBootcampStatus(openBc, "SCREENING");
    expect(screeningBc.status).toBe("SCREENING");

    const activeBc = transitionBootcampStatus(screeningBc, "ACTIVE");
    expect(activeBc.status).toBe("ACTIVE");

    const completedBc = transitionBootcampStatus(activeBc, "COMPLETED");
    expect(completedBc.status).toBe("COMPLETED");

    const archivedBc = transitionBootcampStatus(completedBc, "ARCHIVED");
    expect(archivedBc.status).toBe("ARCHIVED");
  });

  test("rejects illegal transitions (400)", () => {
    const bootcamp = {
      id: "bc-1",
      status: "ACTIVE",
    };

    // Cannot regress from ACTIVE back to DRAFT or OPEN
    expect(() => transitionBootcampStatus(bootcamp, "DRAFT")).toThrow(/Invalid status transition/i);
    expect(() => transitionBootcampStatus(bootcamp, "OPEN")).toThrow(/Invalid status transition/i);
  });

  test("locks scoring weights once bootcamp is ACTIVE (409)", () => {
    const activeBootcamp = {
      id: "bc-1",
      status: "ACTIVE",
      weights: { attendance: 25, individualTask: 25, groupMilestone: 25, peerReview: 25 },
    };

    expect(() =>
      updateBootcampWeights(activeBootcamp, {
        attendance: 30,
        individualTask: 30,
        groupMilestone: 20,
        peerReview: 20,
      })
    ).toThrow(/Cannot modify scoring weights of an active or completed bootcamp/i);

    // DRAFT bootcamp can freely update weights
    const draftBootcamp = {
      id: "bc-2",
      status: "DRAFT",
      weights: { attendance: 25, individualTask: 25, groupMilestone: 25, peerReview: 25 },
    };

    const updated = updateBootcampWeights(draftBootcamp, {
      attendance: 30,
      individualTask: 30,
      groupMilestone: 20,
      peerReview: 20,
    });
    expect(updated.weights.attendance).toBe(30);
  });
});

describe("bootcamps.service - Applicant Screening", () => {
  const enrollment = {
    id: "enr-1",
    bootcampId: "bc-1",
    userId: "usr-guest-1",
    status: "APPLIED",
  };

  test("screenApplicant accepts APPLIED candidate into ENROLLED status", () => {
    const accepted = screenApplicant({
      enrollment,
      decision: "ACCEPT",
      adminId: "admin-1",
    });

    expect(accepted.status).toBe("ENROLLED");
    expect(accepted.screenedBy).toBe("admin-1");
    expect(accepted.screenedAt).toBeDefined();
  });

  test("screenApplicant rejects APPLIED candidate with reason into REJECTED status", () => {
    const rejected = screenApplicant({
      enrollment,
      decision: "REJECT",
      adminId: "admin-1",
      reason: "Prerequisite programming experience not met",
    });

    expect(rejected.status).toBe("REJECTED");
    expect(rejected.screenedBy).toBe("admin-1");
    expect(rejected.rejectionReason).toBe("Prerequisite programming experience not met");
  });

  test("rejects screening non-APPLIED enrollment (400)", () => {
    expect(() =>
      screenApplicant({
        enrollment: { ...enrollment, status: "ENROLLED" },
        decision: "ACCEPT",
        adminId: "admin-1",
      })
    ).toThrow(/Only APPLIED enrollments can be screened/i);
  });
});

describe("bootcamps.service - Edit & Delete/Archive Actions", () => {
  test("updateBootcamp validates fields and dates and persists updates", async () => {
    const start = new Date("2026-06-01T00:00:00.000Z");
    const end = new Date("2026-08-01T00:00:00.000Z");

    const mockDb = {
      bootcamp: {
        findUnique: vi.fn().mockResolvedValue({
          id: "bc-1",
          title: "Old Title",
          startDate: start,
          endDate: end,
          status: "DRAFT",
        }),
        update: vi.fn().mockImplementation(async ({ data }) => ({
          id: "bc-1",
          ...data,
        })),
      },
    };

    const updated = await updateBootcamp(
      "bc-1",
      { title: "Updated Title", maxApplicants: 60 },
      { prisma: mockDb }
    );
    expect(updated.title).toBe("Updated Title");
    expect(updated.maxApplicants).toBe(60);

    await expect(
      updateBootcamp("bc-1", { title: "   " }, { prisma: mockDb })
    ).rejects.toThrow("Bootcamp title cannot be empty.");
  });

  test("deleteBootcamp deletes unused DRAFT bootcamps and archives active ones", async () => {
    const mockDb = {
      bootcamp: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({
            id: "bc-draft",
            status: "DRAFT",
            _count: { enrollments: 0, sessions: 0, tasks: 0 },
          })
          .mockResolvedValueOnce({
            id: "bc-active",
            status: "ACTIVE",
            _count: { enrollments: 12, sessions: 3, tasks: 2 },
          }),
        delete: vi.fn().mockResolvedValue({ id: "bc-draft" }),
        update: vi.fn().mockResolvedValue({ id: "bc-active", status: "ARCHIVED" }),
      },
    };

    const draftRes = await deleteBootcamp("bc-draft", { prisma: mockDb });
    expect(draftRes.deleted).toBe(true);
    expect(mockDb.bootcamp.delete).toHaveBeenCalledWith({ where: { id: "bc-draft" } });

    const activeRes = await deleteBootcamp("bc-active", { prisma: mockDb });
    expect(activeRes.archived).toBe(true);
    expect(mockDb.bootcamp.update).toHaveBeenCalledWith({
      where: { id: "bc-active" },
      data: { status: "ARCHIVED" },
      include: { division: true },
    });
  });
});

describe("bootcamps.service - screenApplicantAction (Guest-to-Student admission)", () => {
  const buildMockDb = (enrollmentOverride = {}) => {
    const baseEnrollment = {
      id: "enr-1",
      userId: "usr-guest-1",
      bootcampId: "bc-1",
      status: "APPLICANT",
      user: {
        id: "usr-guest-1",
        fullName: "Helen Berhanu",
        email: "helen@csec.astu.edu.et",
        department: null,
      },
      bootcamp: {
        id: "bc-1",
        title: "Fullstack Web Bootcamp",
        divisionId: "div-dev",
      },
      ...enrollmentOverride,
    };

    const tx = {
      enrollment: {
        findUnique: vi.fn().mockResolvedValue(baseEnrollment),
        update: vi.fn().mockImplementation(async ({ data }) => ({
          ...baseEnrollment,
          ...data,
        })),
      },
      userRoleAssignment: {
        upsert: vi.fn().mockResolvedValue({
          id: "ura-student-1",
          userId: baseEnrollment.userId,
          role: "STUDENT",
          scopeType: "BOOTCAMP",
          scopeId: baseEnrollment.bootcampId,
        }),
        delete: vi.fn(),
        deleteMany: vi.fn(),
      },
      user: {
        update: vi.fn().mockResolvedValue({
          ...baseEnrollment.user,
          department: baseEnrollment.bootcamp.divisionId,
        }),
      },
      notification: {
        create: vi.fn().mockResolvedValue({ id: "notif-1" }),
      },
    };

    const prismaMock = {
      $transaction: vi.fn(async (cb) => cb(tx)),
    };

    return { prismaMock, tx, baseEnrollment };
  };

  test("ACCEPT transitions APPLICANT to STUDENT, upserts BOOTCAMP-scoped STUDENT role while retaining GUEST, sets empty department, and creates notification inside $transaction", async () => {
    const { prismaMock, tx } = buildMockDb();

    const updated = await screenApplicantAction("enr-1", "ACCEPT", "admin-1", undefined, {
      bootcampId: "bc-1",
      prisma: prismaMock,
    });

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(updated.status).toBe("STUDENT");
    expect(tx.enrollment.update).toHaveBeenCalledWith({
      where: { id: "enr-1" },
      data: { status: "STUDENT" },
      include: { user: true, bootcamp: true },
    });
    expect(tx.userRoleAssignment.upsert).toHaveBeenCalledWith({
      where: {
        userId_role_scopeType_scopeId: {
          userId: "usr-guest-1",
          role: "STUDENT",
          scopeType: "BOOTCAMP",
          scopeId: "bc-1",
        },
      },
      update: {},
      create: {
        userId: "usr-guest-1",
        role: "STUDENT",
        scopeType: "BOOTCAMP",
        scopeId: "bc-1",
      },
    });
    expect(tx.userRoleAssignment.delete).not.toHaveBeenCalled();
    expect(tx.userRoleAssignment.deleteMany).not.toHaveBeenCalled();
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: "usr-guest-1" },
      data: { department: "div-dev" },
    });
    expect(tx.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "usr-guest-1",
          channel: "IN_APP",
          eventType: "APPLICATION_ACCEPTED",
        }),
      })
    );
  });

  test("ACCEPT keeps existing user.department when already set", async () => {
    const { prismaMock, tx } = buildMockDb({
      user: {
        id: "usr-guest-1",
        fullName: "Helen Berhanu",
        email: "helen@csec.astu.edu.et",
        department: "div-cyber",
      },
    });

    await screenApplicantAction("enr-1", "ACCEPT", "admin-1", undefined, {
      bootcampId: "bc-1",
      prisma: prismaMock,
    });

    expect(tx.user.update).not.toHaveBeenCalled();
  });

  test("REJECT transitions APPLICANT to APPLICANT_REJECTED without granting STUDENT role and creates notification", async () => {
    const { prismaMock, tx } = buildMockDb();

    const updated = await screenApplicantAction(
      "enr-1",
      "REJECT",
      "admin-1",
      "Missing prerequisites",
      {
        bootcampId: "bc-1",
        prisma: prismaMock,
      }
    );

    expect(updated.status).toBe("APPLICANT_REJECTED");
    expect(tx.userRoleAssignment.upsert).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "usr-guest-1",
          channel: "IN_APP",
          eventType: "APPLICATION_REJECTED",
        }),
      })
    );
  });

  test("rejects cross-Bootcamp enrollmentId mismatch", async () => {
    const { prismaMock, tx } = buildMockDb({ bootcampId: "bc-other" });

    await expect(
      screenApplicantAction("enr-1", "ACCEPT", "admin-1", undefined, {
        bootcampId: "bc-1",
        prisma: prismaMock,
      })
    ).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringMatching(/does not belong to this bootcamp/i),
    });

    expect(tx.enrollment.update).not.toHaveBeenCalled();
    expect(tx.userRoleAssignment.upsert).not.toHaveBeenCalled();
  });

  test("rejects screening enrollment that is not in APPLICANT status", async () => {
    const { prismaMock, tx } = buildMockDb({ status: "STUDENT" });

    await expect(
      screenApplicantAction("enr-1", "ACCEPT", "admin-1", undefined, {
        bootcampId: "bc-1",
        prisma: prismaMock,
      })
    ).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringMatching(/Only APPLICANT enrollments can be screened/i),
    });

    expect(tx.enrollment.update).not.toHaveBeenCalled();
  });

  test("controller normalizes canonical and legacy { status, note } payloads to ACCEPT/REJECT", () => {
    expect(
      normalizeScreenPayload({ enrollmentId: "enr-1", decision: "ACCEPT", reason: "Great fit" })
    ).toEqual({
      enrollmentId: "enr-1",
      decision: "ACCEPT",
      reason: "Great fit",
    });

    expect(
      normalizeScreenPayload({ enrollmentId: "enr-1", status: "STUDENT", note: "Strong portfolio" })
    ).toEqual({
      enrollmentId: "enr-1",
      decision: "ACCEPT",
      reason: "Strong portfolio",
    });

    expect(
      normalizeScreenPayload({
        enrollmentId: "enr-2",
        status: "APPLICANT_REJECTED",
        note: "Not ready yet",
      })
    ).toEqual({
      enrollmentId: "enr-2",
      decision: "REJECT",
      reason: "Not ready yet",
    });
  });
});

