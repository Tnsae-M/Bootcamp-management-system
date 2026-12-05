import { describe, test, expect, vi, beforeEach } from "vitest";

const mockTx = {
  inductionDecision: { upsert: vi.fn() },
  enrollment: { update: vi.fn() },
  userRoleAssignment: { upsert: vi.fn() },
  auditLog: { create: vi.fn() },
};

const mockPrisma = {
  bootcamp: { findUnique: vi.fn() },
  session: { count: vi.fn() },
  attendanceRecord: { count: vi.fn() },
  submission: { findMany: vi.fn() },
  peerReview: { findMany: vi.fn() },
  enrollment: { findUnique: vi.fn(), update: vi.fn() },
  inductionDecision: { upsert: vi.fn() },
  userRoleAssignment: { upsert: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(async (cb) => cb(mockTx)),
};

vi.mock("../src/config/prisma.js", () => ({
  default: mockPrisma,
}));

const {
  buildRankedLeaderboard,
  recordInductionDecision,
  computeBootcampLeaderboard,
  recordDecisionAction,
} = await import("../src/modules/induction/induction.service.js");
const { recordDecision: recordDecisionController } = await import(
  "../src/modules/induction/induction.controller.js"
);

describe("induction.service - buildRankedLeaderboard", () => {
  test("computes scores and ranks students in descending order", () => {
    const weights = {
      attendanceWeight: 20,
      individualTaskWeight: 40,
      groupMilestoneWeight: 30,
      peerReviewWeight: 10
    };

    const students = [
      {
        userId: "u-bob",
        fullName: "Bob Smith",
        signals: {
          attendanceRate: 70,       // 14
          avgIndividualScore: 60,    // 24
          avgMilestoneScore: 70,     // 21
          avgPeerReviewScore: 3.0    // (3/5)*100 = 60 -> 6
          // Total Bob = 14 + 24 + 21 + 6 = 65.0
        }
      },
      {
        userId: "u-alice",
        fullName: "Alice Doe",
        signals: {
          attendanceRate: 100,       // 20
          avgIndividualScore: 90,    // 36
          avgMilestoneScore: 90,     // 27
          avgPeerReviewScore: 4.5    // (4.5/5)*100 = 90 -> 9
          // Total Alice = 20 + 36 + 27 + 9 = 92.0
        }
      }
    ];

    const leaderboard = buildRankedLeaderboard({ students, weights });

    expect(leaderboard).toHaveLength(2);

    // Alice should be rank 1
    expect(leaderboard[0].userId).toBe("u-alice");
    expect(leaderboard[0].rank).toBe(1);
    expect(leaderboard[0].computedScore).toBe(92.0);

    // Bob should be rank 2
    expect(leaderboard[1].userId).toBe("u-bob");
    expect(leaderboard[1].rank).toBe(2);
    expect(leaderboard[1].computedScore).toBe(65.0);
  });

  test("attaches recommendation flag when cutoffThreshold is specified", () => {
    const weights = {
      attendanceWeight: 25,
      individualTaskWeight: 25,
      groupMilestoneWeight: 25,
      peerReviewWeight: 25
    };

    const students = [
      {
        userId: "u-pass",
        fullName: "Passing Student",
        signals: {
          attendanceRate: 80,
          avgIndividualScore: 80,
          avgMilestoneScore: 80,
          avgPeerReviewScore: 4.0 // (4/5)*100 = 80 -> Score: 80.0
        }
      },
      {
        userId: "u-fail",
        fullName: "Failing Student",
        signals: {
          attendanceRate: 50,
          avgIndividualScore: 50,
          avgMilestoneScore: 50,
          avgPeerReviewScore: 2.5 // (2.5/5)*100 = 50 -> Score: 50.0
        }
      }
    ];

    const cutoff = 70.0;
    const leaderboard = buildRankedLeaderboard({
      students,
      weights,
      cutoffThreshold: cutoff
    });

    expect(leaderboard[0].recommendation).toBe("RECOMMENDED_PASS");
    expect(leaderboard[1].recommendation).toBe("RECOMMENDED_FAIL");
  });

  test("includes enrollmentId, currentStatus, and inductionDecision in every returned item", () => {
    const weights = {
      attendanceWeight: 25,
      individualTaskWeight: 25,
      groupMilestoneWeight: 25,
      peerReviewWeight: 25,
    };

    const existingDecision = {
      id: "dec-1",
      decision: "INDUCTED",
      computedScoreAtDecision: 88,
      overrideNote: "Strong capstone demo",
    };

    const students = [
      {
        userId: "u-1",
        enrollmentId: "enr-1",
        fullName: "Abebe Bikila",
        currentStatus: "INDUCTED",
        inductionDecision: existingDecision,
        signals: {
          attendanceRate: 90,
          avgIndividualScore: 85,
          avgMilestoneScore: 90,
          avgPeerReviewScore: 4.4,
        },
      },
      {
        userId: "u-2",
        enrollmentId: "enr-2",
        fullName: "Kebede Tadesse",
        currentStatus: "STUDENT",
        inductionDecision: null,
        signals: {
          attendanceRate: 70,
          avgIndividualScore: 70,
          avgMilestoneScore: 70,
          avgPeerReviewScore: 3.5,
        },
      },
    ];

    const leaderboard = buildRankedLeaderboard({
      students,
      weights,
      cutoffThreshold: 75,
    });

    expect(leaderboard[0]).toMatchObject({
      enrollmentId: "enr-1",
      userId: "u-1",
      currentStatus: "INDUCTED",
      inductionDecision: existingDecision,
    });
    expect(leaderboard[1]).toMatchObject({
      enrollmentId: "enr-2",
      userId: "u-2",
      currentStatus: "STUDENT",
      inductionDecision: null,
    });
  });
});

describe("induction.service - recordInductionDecision", () => {
  const completedBootcamp = {
    id: "bc-dev-2026",
    divisionId: "div-dev-123",
    status: "COMPLETED"
  };

  const student = {
    userId: "u-student-1",
    enrollmentId: "enr-999",
    computedScore: 84.5
  };

  test("rejects induction decision if bootcamp is not in COMPLETED status (422)", () => {
    const activeBootcamp = { ...completedBootcamp, status: "ACTIVE" };

    expect(() =>
      recordInductionDecision({
        bootcamp: activeBootcamp,
        student,
        decision: "INDUCTED",
        decidedBy: "u-admin-head"
      })
    ).toThrow("Cannot record induction decision: Bootcamp must be COMPLETED");
  });

  test("promotes student to DIVISION_MEMBER scoped to division when INDUCTED", () => {
    const result = recordInductionDecision({
      bootcamp: completedBootcamp,
      student,
      decision: "INDUCTED",
      decidedBy: "u-admin-head",
      overrideNote: "Outstanding project leadership"
    });

    expect(result.decisionRecord.decision).toBe("INDUCTED");
    expect(result.decisionRecord.enrollmentId).toBe("enr-999");
    expect(result.decisionRecord.computedScoreAtDecision).toBe(84.5);
    expect(result.decisionRecord.overrideNote).toBe("Outstanding project leadership");
    expect(result.decisionRecord.decidedBy).toBe("u-admin-head");

    // Role promotion verification
    expect(result.promotedRoleAssignment).toEqual({
      userId: "u-student-1",
      role: "DIVISION_MEMBER",
      scopeType: "DIVISION",
      scopeId: "div-dev-123"
    });
  });

  test("does not generate role promotion when NOT_INDUCTED", () => {
    const result = recordInductionDecision({
      bootcamp: completedBootcamp,
      student,
      decision: "NOT_INDUCTED",
      decidedBy: "u-admin-head"
    });

    expect(result.decisionRecord.decision).toBe("NOT_INDUCTED");
    expect(result.promotedRoleAssignment).toBeNull();
  });

  test("allows admin to induct student below cutoff (human override freedom)", () => {
    const lowScoringStudent = {
      userId: "u-low-grower",
      enrollmentId: "enr-low",
      computedScore: 62.0 // Below 70% threshold
    };

    const result = recordInductionDecision({
      bootcamp: completedBootcamp,
      student: lowScoringStudent,
      decision: "INDUCTED",
      decidedBy: "u-admin-head",
      overrideNote: "Demonstrated massive growth in capstone demo"
    });

    expect(result.decisionRecord.decision).toBe("INDUCTED");
    expect(result.decisionRecord.overrideNote).toBe("Demonstrated massive growth in capstone demo");
    expect(result.promotedRoleAssignment).toBeDefined();
    expect(result.promotedRoleAssignment.role).toBe("DIVISION_MEMBER");
  });

  test("allows admin override without an override note (note is optional)", () => {
    const studentNoNote = {
      userId: "u-any",
      enrollmentId: "enr-any",
      computedScore: 75.0
    };

    const result = recordInductionDecision({
      bootcamp: completedBootcamp,
      student: studentNoNote,
      decision: "INDUCTED",
      decidedBy: "u-admin-head"
      // No overrideNote passed
    });

    expect(result.decisionRecord.overrideNote).toBeNull();
    expect(result.decisionRecord.decision).toBe("INDUCTED");
  });
});

describe("induction.service - computeBootcampLeaderboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("retains STUDENT, INDUCTED, and NOT_INDUCTED enrollments with inductionDecision and computes real weighted scores", async () => {
    const decisionRow = {
      id: "dec-1",
      enrollmentId: "enr-inducted",
      decision: "INDUCTED",
      computedScoreAtDecision: 85,
      overrideNote: "Great capstone",
      decidedById: "u-admin",
      decidedAt: new Date("2026-11-20T00:00:00Z"),
    };

    mockPrisma.bootcamp.findUnique.mockResolvedValue({
      id: "bc-1",
      divisionId: "div-1",
      status: "COMPLETED",
      attendanceWeight: 20,
      individualTaskWeight: 40,
      groupMilestoneWeight: 30,
      peerReviewWeight: 10,
      enrollments: [
        {
          id: "enr-inducted",
          userId: "u-1",
          status: "INDUCTED",
          user: { id: "u-1", fullName: "Hana Tesfaye" },
          inductionDecision: decisionRow,
        },
        {
          id: "enr-pending",
          userId: "u-2",
          status: "STUDENT",
          user: { id: "u-2", fullName: "Dawit Bekele" },
          inductionDecision: null,
        },
      ],
    });

    // 4 approved sessions; u-1 attended 4 (100%), u-2 attended 2 (50%)
    mockPrisma.session.count.mockResolvedValue(4);
    mockPrisma.attendanceRecord.count.mockImplementation(async ({ where }) =>
      where.userId === "u-1" ? 4 : 2
    );

    // u-1 individual: 80/100 (80%), u-1 milestone: 90/100 (90%)
    // u-2 individual: 60/100 (60%), u-2 milestone: 50/100 (50%)
    mockPrisma.submission.findMany.mockImplementation(async ({ where }) => {
      if (where.task?.type === "INDIVIDUAL") {
        return where.userId === "u-1"
          ? [{ score: 80, task: { maxScore: 100 } }]
          : [{ score: 60, task: { maxScore: 100 } }];
      }
      const memberUserId = where.group?.members?.some?.userId;
      return memberUserId === "u-1"
        ? [{ score: 90, task: { maxScore: 100 } }]
        : [{ score: 50, task: { maxScore: 100 } }];
    });

    // u-1 peer review avg = 4.0 -> 80% * 10 = 8 -> total u-1 = 20 + 32 + 27 + 8 = 87.0
    // u-2 peer review avg = 3.0 -> 60% * 10 = 6 -> total u-2 = 10 + 24 + 15 + 6 = 55.0
    mockPrisma.peerReview.findMany.mockImplementation(async ({ where }) =>
      where.revieweeId === "u-1" ? [{ rating: 4 }, { rating: 4 }] : [{ rating: 3 }]
    );

    const leaderboard = await computeBootcampLeaderboard("bc-1");

    expect(mockPrisma.bootcamp.findUnique).toHaveBeenCalledWith({
      where: { id: "bc-1" },
      include: {
        enrollments: {
          where: { status: { in: ["STUDENT", "INDUCTED", "NOT_INDUCTED"] } },
          include: { user: true, inductionDecision: true },
        },
      },
    });

    expect(leaderboard).toHaveLength(2);
    expect(leaderboard[0]).toMatchObject({
      enrollmentId: "enr-inducted",
      userId: "u-1",
      fullName: "Hana Tesfaye",
      currentStatus: "INDUCTED",
      inductionDecision: decisionRow,
      computedScore: 87,
      rank: 1,
      recommendation: "RECOMMENDED_PASS",
      signals: {
        attendanceRate: 100,
        avgIndividualScore: 80,
        avgMilestoneScore: 90,
        avgPeerReviewScore: 4,
      },
    });
    expect(leaderboard[1]).toMatchObject({
      enrollmentId: "enr-pending",
      userId: "u-2",
      fullName: "Dawit Bekele",
      currentStatus: "STUDENT",
      inductionDecision: null,
      computedScore: 55,
      rank: 2,
      recommendation: "RECOMMENDED_FAIL",
      signals: {
        attendanceRate: 50,
        avgIndividualScore: 60,
        avgMilestoneScore: 50,
        avgPeerReviewScore: 3,
      },
    });
  });
});

describe("induction.service - recordDecisionAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("computes real weighted score, upserts DIVISION_MEMBER role, and writes AuditLog inside transaction even without overrideNote", async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: "enr-42",
      userId: "u-student-42",
      bootcampId: "bc-completed",
      status: "STUDENT",
      bootcamp: {
        id: "bc-completed",
        divisionId: "div-dev",
        status: "COMPLETED",
        attendanceWeight: 20,
        individualTaskWeight: 40,
        groupMilestoneWeight: 30,
        peerReviewWeight: 10,
      },
      user: { id: "u-student-42", fullName: "Sara Alemu" },
    });

    // Attendance: 3/4 = 75% -> 15
    // Individual: 70/100 = 70% -> 28
    // Milestone: 50/100 = 50% -> 15
    // Peer review: 3.5/5 = 70% -> 7
    // Total real score = 15 + 28 + 15 + 7 = 65 (NOT hardcoded 80)
    mockPrisma.session.count.mockResolvedValue(4);
    mockPrisma.attendanceRecord.count.mockResolvedValue(3);
    mockPrisma.submission.findMany.mockImplementation(async ({ where }) => {
      if (where.task?.type === "INDIVIDUAL") {
        return [{ score: 70, task: { maxScore: 100 } }];
      }
      return [{ score: 50, task: { maxScore: 100 } }];
    });
    mockPrisma.peerReview.findMany.mockResolvedValue([{ rating: 3 }, { rating: 4 }]);

    const savedDecisionRow = {
      id: "dec-42",
      enrollmentId: "enr-42",
      decision: "INDUCTED",
      computedScoreAtDecision: 65,
      overrideNote: null,
      decidedById: "u-admin-1",
    };
    mockTx.inductionDecision.upsert.mockResolvedValue(savedDecisionRow);

    const result = await recordDecisionAction({
      enrollmentId: "enr-42",
      decision: "INDUCTED",
      adminId: "u-admin-1",
    });

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mockTx.inductionDecision.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { enrollmentId: "enr-42" },
        create: expect.objectContaining({
          enrollmentId: "enr-42",
          decision: "INDUCTED",
          computedScoreAtDecision: 65,
          overrideNote: null,
          decidedById: "u-admin-1",
        }),
      })
    );
    expect(mockTx.enrollment.update).toHaveBeenCalledWith({
      where: { id: "enr-42" },
      data: { status: "INDUCTED" },
    });
    expect(mockTx.userRoleAssignment.upsert).toHaveBeenCalledWith({
      where: {
        userId_role_scopeType_scopeId: {
          userId: "u-student-42",
          role: "DIVISION_MEMBER",
          scopeType: "DIVISION",
          scopeId: "div-dev",
        },
      },
      update: {},
      create: {
        userId: "u-student-42",
        role: "DIVISION_MEMBER",
        scopeType: "DIVISION",
        scopeId: "div-dev",
      },
    });
    expect(mockTx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "u-admin-1",
        targetType: "ENROLLMENT",
        targetId: "enr-42",
        metadata: expect.objectContaining({
          decision: "INDUCTED",
          computedScoreAtDecision: 65,
          overrideNote: null,
        }),
      }),
    });
    expect(result).toEqual(savedDecisionRow);
  });

  test("records NOT_INDUCTED with overrideNote, writes AuditLog, and does not grant DIVISION_MEMBER", async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: "enr-99",
      userId: "u-student-99",
      bootcampId: "bc-completed",
      status: "STUDENT",
      bootcamp: {
        id: "bc-completed",
        divisionId: "div-dev",
        status: "COMPLETED",
        attendanceWeight: 20,
        individualTaskWeight: 40,
        groupMilestoneWeight: 30,
        peerReviewWeight: 10,
      },
      user: { id: "u-student-99", fullName: "Biniyam Worku" },
    });

    // Attendance: 4/4 = 100% -> 20; Individual: 90 -> 36; Milestone: 90 -> 27; Peer: 4.5 -> 9; Total = 92
    mockPrisma.session.count.mockResolvedValue(4);
    mockPrisma.attendanceRecord.count.mockResolvedValue(4);
    mockPrisma.submission.findMany.mockResolvedValue([
      { score: 90, task: { maxScore: 100 } },
    ]);
    mockPrisma.peerReview.findMany.mockResolvedValue([{ rating: 4 }, { rating: 5 }]);

    mockTx.inductionDecision.upsert.mockResolvedValue({
      id: "dec-99",
      enrollmentId: "enr-99",
      decision: "NOT_INDUCTED",
      computedScoreAtDecision: 92,
      overrideNote: "Academic integrity issue",
      decidedById: "u-admin-1",
    });

    await recordDecisionAction({
      enrollmentId: "enr-99",
      decision: "NOT_INDUCTED",
      adminId: "u-admin-1",
      overrideNote: "Academic integrity issue",
    });

    expect(mockTx.userRoleAssignment.upsert).not.toHaveBeenCalled();
    expect(mockTx.enrollment.update).toHaveBeenCalledWith({
      where: { id: "enr-99" },
      data: { status: "NOT_INDUCTED" },
    });
    expect(mockTx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "u-admin-1",
        targetType: "ENROLLMENT",
        targetId: "enr-99",
        metadata: expect.objectContaining({
          decision: "NOT_INDUCTED",
          computedScoreAtDecision: 92,
          overrideNote: "Academic integrity issue",
        }),
      }),
    });
  });
});

describe("induction.controller - recordDecision", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("accepts fallback req.body.note when overrideNote is omitted", async () => {
    mockPrisma.enrollment.findUnique.mockResolvedValue({
      id: "enr-ctrl-1",
      userId: "u-ctrl-1",
      bootcampId: "bc-ctrl-1",
      status: "STUDENT",
      bootcamp: {
        id: "bc-ctrl-1",
        divisionId: "div-1",
        status: "COMPLETED",
        attendanceWeight: 25,
        individualTaskWeight: 25,
        groupMilestoneWeight: 25,
        peerReviewWeight: 25,
      },
      user: { id: "u-ctrl-1", fullName: "Test Student" },
    });
    mockPrisma.session.count.mockResolvedValue(2);
    mockPrisma.attendanceRecord.count.mockResolvedValue(2);
    mockPrisma.submission.findMany.mockResolvedValue([{ score: 80, task: { maxScore: 100 } }]);
    mockPrisma.peerReview.findMany.mockResolvedValue([{ rating: 4 }]);
    mockTx.inductionDecision.upsert.mockResolvedValue({
      id: "dec-ctrl-1",
      enrollmentId: "enr-ctrl-1",
      decision: "INDUCTED",
      overrideNote: "Legacy note field",
    });

    const req = {
      user: { id: "u-admin-1" },
      body: {
        enrollmentId: "enr-ctrl-1",
        decision: "INDUCTED",
        note: "Legacy note field",
      },
    };
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();

    await recordDecisionController(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(mockTx.inductionDecision.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          overrideNote: "Legacy note field",
        }),
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });
});
