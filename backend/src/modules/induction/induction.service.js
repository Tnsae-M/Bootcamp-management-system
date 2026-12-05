import prisma from "../../config/prisma.js";
import { computeWeightedScore } from "../scoring/scoring.service.js";

const buildError = (msg, code = 400) => {
  const err = new Error(msg);
  err.statusCode = code;
  return err;
};

/**
 * Compiles a ranked leaderboard of enrolled students based on their signals and bootcamp weights.
 */
export const buildRankedLeaderboard = ({
  students,
  weights,
  cutoffThreshold = null,
}) => {
  const scored = students.map((student) => {
    const computedScore = computeWeightedScore(student.signals, weights);
    return {
      enrollmentId: student.enrollmentId ?? null,
      userId: student.userId,
      fullName: student.fullName,
      currentStatus: student.currentStatus ?? null,
      inductionDecision: student.inductionDecision ?? null,
      computedScore,
      signals: student.signals,
    };
  });

  // Sort descending by score
  scored.sort((a, b) => b.computedScore - a.computedScore);

  return scored.map((item, index) => {
    const result = {
      ...item,
      rank: index + 1,
    };

    if (cutoffThreshold !== null && typeof cutoffThreshold === "number") {
      result.recommendation =
        item.computedScore >= cutoffThreshold
          ? "RECOMMENDED_PASS"
          : "RECOMMENDED_FAIL";
    }

    return result;
  });
};

/**
 * Records an induction decision made by an authorized Division Admin.
 */
export const recordInductionDecision = ({
  bootcamp,
  student,
  decision,
  decidedBy,
  overrideNote = null,
}) => {
  if (!bootcamp || bootcamp.status !== "COMPLETED") {
    throw buildError("Cannot record induction decision: Bootcamp must be COMPLETED", 422);
  }

  const decisionRecord = {
    enrollmentId: student.enrollmentId,
    decision,
    computedScoreAtDecision: student.computedScore,
    overrideNote: overrideNote ? overrideNote.trim() : null,
    decidedBy,
    decidedAt: new Date(),
  };

  let promotedRoleAssignment = null;
  if (decision === "INDUCTED") {
    promotedRoleAssignment = {
      userId: student.userId,
      role: "DIVISION_MEMBER",
      scopeType: "DIVISION",
      scopeId: bootcamp.divisionId,
    };
  }

  return {
    decisionRecord,
    promotedRoleAssignment,
  };
};

// ─── Prisma Database Operations ──────────────────────────────────────────────

const extractBootcampWeights = (bootcamp) => ({
  attendanceWeight: bootcamp.attendanceWeight,
  individualTaskWeight: bootcamp.individualTaskWeight,
  groupMilestoneWeight: bootcamp.groupMilestoneWeight,
  peerReviewWeight: bootcamp.peerReviewWeight,
});

const computeStudentSignals = async (userId, bootcampId, cachedTotalSessions = null) => {
  // 1. Attendance rate
  const totalSessions =
    cachedTotalSessions !== null
      ? cachedTotalSessions
      : await prisma.session.count({ where: { bootcampId, status: "APPROVED" } });
  const attended = await prisma.attendanceRecord.count({
    where: { userId, session: { bootcampId }, status: { in: ["PRESENT", "LATE"] } },
  });
  const attendanceRate = totalSessions > 0 ? (attended / totalSessions) * 100 : 100;

  // 2. Individual task average
  const individualSubs = await prisma.submission.findMany({
    where: { userId, task: { bootcampId, type: "INDIVIDUAL" }, status: "GRADED" },
    include: { task: true },
  });
  const individualAvg =
    individualSubs.length > 0
      ? individualSubs.reduce((sum, s) => sum + (s.score / s.task.maxScore) * 100, 0) /
        individualSubs.length
      : 0;

  // 3. Group milestone average
  const milestoneSubs = await prisma.submission.findMany({
    where: {
      task: { bootcampId, type: "GROUP_MILESTONE" },
      group: { members: { some: { userId } } },
      status: "GRADED",
    },
    include: { task: true },
  });
  const milestoneAvg =
    milestoneSubs.length > 0
      ? milestoneSubs.reduce((sum, s) => sum + (s.score / s.task.maxScore) * 100, 0) /
        milestoneSubs.length
      : 0;

  // 4. Peer review score average (1–5 rating scale expected by computeWeightedScore)
  const peerReviews = await prisma.peerReview.findMany({
    where: { revieweeId: userId, submission: { task: { bootcampId } } },
  });
  const peerReviewAvg =
    peerReviews.length > 0
      ? peerReviews.reduce((sum, r) => sum + r.rating, 0) / peerReviews.length
      : 5;

  return {
    attendanceRate,
    avgIndividualScore: individualAvg,
    avgMilestoneScore: milestoneAvg,
    avgPeerReviewScore: peerReviewAvg,
  };
};

export const computeBootcampLeaderboard = async (bootcampId) => {
  const bootcamp = await prisma.bootcamp.findUnique({
    where: { id: bootcampId },
    include: {
      enrollments: {
        where: { status: { in: ["STUDENT", "INDUCTED", "NOT_INDUCTED"] } },
        include: { user: true, inductionDecision: true },
      },
    },
  });
  if (!bootcamp) throw buildError("Bootcamp not found", 404);

  const weights = extractBootcampWeights(bootcamp);
  const totalSessions = await prisma.session.count({
    where: { bootcampId, status: "APPROVED" },
  });

  // Build signals for each enrolled student
  const students = await Promise.all(
    bootcamp.enrollments.map(async (enr) => {
      const signals = await computeStudentSignals(enr.userId, bootcampId, totalSessions);

      return {
        userId: enr.userId,
        enrollmentId: enr.id,
        fullName: enr.user.fullName,
        currentStatus: enr.status,
        inductionDecision: enr.inductionDecision ?? null,
        signals,
      };
    })
  );

  return buildRankedLeaderboard({
    students,
    weights,
    cutoffThreshold: 75,
  });
};

export const recordDecisionAction = async ({
  enrollmentId,
  decision,
  adminId,
  overrideNote,
}) => {
  if (!["INDUCTED", "NOT_INDUCTED"].includes(decision)) {
    throw buildError("Invalid induction decision: must be INDUCTED or NOT_INDUCTED", 400);
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: { bootcamp: true, user: true },
  });
  if (!enrollment) throw buildError("Enrollment not found", 404);

  const signals = await computeStudentSignals(enrollment.userId, enrollment.bootcampId);
  const weights = extractBootcampWeights(enrollment.bootcamp);
  const computedScore = computeWeightedScore(signals, weights);

  const result = recordInductionDecision({
    bootcamp: enrollment.bootcamp,
    student: {
      userId: enrollment.userId,
      enrollmentId: enrollment.id,
      computedScore,
    },
    decision,
    decidedBy: adminId,
    overrideNote,
  });

  return await prisma.$transaction(async (tx) => {
    // Upsert InductionDecision record
    const savedDecision = await tx.inductionDecision.upsert({
      where: { enrollmentId },
      update: {
        decision: result.decisionRecord.decision,
        computedScoreAtDecision: result.decisionRecord.computedScoreAtDecision,
        overrideNote: result.decisionRecord.overrideNote,
        decidedById: adminId,
      },
      create: {
        enrollmentId,
        decision: result.decisionRecord.decision,
        computedScoreAtDecision: result.decisionRecord.computedScoreAtDecision,
        overrideNote: result.decisionRecord.overrideNote,
        decidedById: adminId,
      },
    });

    // Update enrollment status
    await tx.enrollment.update({
      where: { id: enrollmentId },
      data: {
        status: decision === "INDUCTED" ? "INDUCTED" : "NOT_INDUCTED",
      },
    });

    // Promote user role assignment to DIVISION_MEMBER scoped to Division if INDUCTED
    if (result.promotedRoleAssignment) {
      const { userId, role, scopeType, scopeId } = result.promotedRoleAssignment;
      await tx.userRoleAssignment.upsert({
        where: {
          userId_role_scopeType_scopeId: {
            userId,
            role,
            scopeType,
            scopeId,
          },
        },
        update: {},
        create: {
          userId,
          role,
          scopeType,
          scopeId,
        },
      });
    }

    // Record AuditLog entry for accountability regardless of whether overrideNote was provided (ADR-0008)
    await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: "INDUCTION_DECISION",
        targetType: "ENROLLMENT",
        targetId: enrollmentId,
        metadata: {
          userId: enrollment.userId,
          bootcampId: enrollment.bootcampId,
          divisionId: enrollment.bootcamp.divisionId,
          decision: result.decisionRecord.decision,
          computedScoreAtDecision: result.decisionRecord.computedScoreAtDecision,
          overrideNote: result.decisionRecord.overrideNote,
        },
      },
    });

    return savedDecision;
  });
};
