// Bootcamps Service - BMS Core Domain Logic
import prisma from "../../config/prisma.js";
import { resolveAdminDivisionScope } from "../../utils/scopeVisibility.js";

export const BOOTCAMP_STATUSES = {
  DRAFT: "DRAFT",
  OPEN: "OPEN",
  SCREENING: "SCREENING",
  ACTIVE: "ACTIVE",
  COMPLETED: "COMPLETED",
  ARCHIVED: "ARCHIVED",
};

const ALLOWED_TRANSITIONS = {
  DRAFT: ["OPEN", "ARCHIVED"],
  OPEN: ["SCREENING", "ARCHIVED"],
  SCREENING: ["ACTIVE", "ARCHIVED"],
  ACTIVE: ["COMPLETED", "ARCHIVED"],
  COMPLETED: ["ARCHIVED"],
  ARCHIVED: [],
};

export const buildError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Validates bootcamp schedule dates
 */
export const validateBootcampDates = (startDate, endDate) => {
  if (!startDate || !endDate) {
    throw buildError("Start date and end date are required.", 400);
  }
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    throw buildError("Invalid date format.", 400);
  }
  if (start >= end) {
    throw buildError("Start date must be before end date.", 400);
  }
  return true;
};

/**
 * Validates that scoring weights are non-negative and sum to exactly 100
 */
export const validateScoringWeights = (weights) => {
  if (!weights || typeof weights !== "object") {
    throw buildError("Scoring weights object is required.", 400);
  }
  const { attendance, individualTask, groupMilestone, peerReview } = weights;
  const values = [attendance, individualTask, groupMilestone, peerReview];

  for (const val of values) {
    if (typeof val !== "number" || isNaN(val) || val < 0) {
      throw buildError("Each scoring weight must be non-negative.", 400);
    }
  }

  const sum = attendance + individualTask + groupMilestone + peerReview;
  if (sum !== 100) {
    throw buildError(`Scoring weights must sum to 100 (current sum: ${sum}).`, 400);
  }
  return true;
};

/**
 * Transitions bootcamp status according to the domain state machine
 */
export const transitionBootcampStatus = (bootcamp, nextStatus) => {
  if (!bootcamp) throw buildError("Bootcamp is required.", 400);
  const currentStatus = bootcamp.status || BOOTCAMP_STATUSES.DRAFT;

  const validNext = ALLOWED_TRANSITIONS[currentStatus];
  if (!validNext || !validNext.includes(nextStatus)) {
    throw buildError(
      `Invalid status transition from ${currentStatus} to ${nextStatus}.`,
      400
    );
  }

  // Preconditions on transition
  if (nextStatus === BOOTCAMP_STATUSES.OPEN) {
    validateBootcampDates(bootcamp.startDate, bootcamp.endDate);
    if (bootcamp.weights) {
      validateScoringWeights(bootcamp.weights);
    }
  }

  return {
    ...bootcamp,
    status: nextStatus,
    updatedAt: new Date(),
  };
};

/**
 * Updates scoring weights with locking when bootcamp is ACTIVE or later
 */
export const updateBootcampWeights = (bootcamp, weights) => {
  if (!bootcamp) throw buildError("Bootcamp is required.", 400);

  if (
    bootcamp.status === BOOTCAMP_STATUSES.ACTIVE ||
    bootcamp.status === BOOTCAMP_STATUSES.COMPLETED ||
    bootcamp.status === BOOTCAMP_STATUSES.ARCHIVED
  ) {
    throw buildError(
      "Cannot modify scoring weights of an active or completed bootcamp.",
      409
    );
  }

  validateScoringWeights(weights);

  return {
    ...bootcamp,
    weights: { ...weights },
    updatedAt: new Date(),
  };
};

/**
 * Screens an applicant into ENROLLED (accepted) or REJECTED
 */
export const screenApplicant = ({ enrollment, decision, adminId, reason }) => {
  if (!enrollment) throw buildError("Enrollment is required.", 400);
  if (enrollment.status !== "APPLIED") {
    throw buildError("Only APPLIED enrollments can be screened.", 400);
  }

  if (decision === "ACCEPT") {
    return {
      ...enrollment,
      status: "ENROLLED",
      screenedBy: adminId,
      screenedAt: new Date(),
    };
  } else if (decision === "REJECT") {
    return {
      ...enrollment,
      status: "REJECTED",
      rejectionReason: reason || "Application not accepted",
      screenedBy: adminId,
      screenedAt: new Date(),
    };
  } else {
    throw buildError(`Invalid screening decision: ${decision}. Must be ACCEPT or REJECT.`, 400);
  }
};

/**
 * Prisma Database operations for Bootcamps
 */
export const createBootcamp = async (divisionId, payload, startDate, endDate, createdBy) => {
  validateBootcampDates(startDate, endDate);

  const division = await prisma.division.findUnique({ where: { id: divisionId } });
  if (!division) throw buildError("Division not found.", 404);

  const weights = {
    attendance: payload.attendanceWeight ?? 20,
    individualTask: payload.individualTaskWeight ?? 40,
    groupMilestone: payload.groupMilestoneWeight ?? 30,
    peerReview: payload.peerReviewWeight ?? 10,
  };
  validateScoringWeights(weights);

  return await prisma.bootcamp.create({
    data: {
      divisionId,
      title: payload.title || payload.name,
      description: payload.description,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      attendanceWeight: weights.attendance,
      individualTaskWeight: weights.individualTask,
      groupMilestoneWeight: weights.groupMilestone,
      peerReviewWeight: weights.peerReview,
      status: "DRAFT",
    },
    include: {
      division: true,
    },
  });
};

export const getBootcamps = async (filters = {}, options = {}) => {
  const { scope, user, activeRole, db = prisma } = options;
  const where = { ...filters };

  if (scope === "managed") {
    if (!user) {
      throw buildError("Authentication required.", 401);
    }

    const adminScope = await resolveAdminDivisionScope(user, { activeRole, db });
    if (!adminScope.isSuperAdmin) {
      if (adminScope.divisionIds.length === 0) {
        return [];
      }

      if (where.divisionId) {
        if (!adminScope.divisionIds.includes(where.divisionId)) {
          return [];
        }
      } else {
        where.divisionId = { in: adminScope.divisionIds };
      }
    }
  }

  return await db.bootcamp.findMany({
    where,
    include: {
      division: true,
      _count: {
        select: { enrollments: true, sessions: true, tasks: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
};

export const getBootcampById = async (id) => {
  const bootcamp = await prisma.bootcamp.findUnique({
    where: { id },
    include: {
      division: true,
      sessions: { orderBy: { startTime: "asc" } },
      tasks: { orderBy: { deadline: "asc" } },
      groups: { include: { members: { include: { user: true } } } },
      _count: { select: { enrollments: true } },
    },
  });
  if (!bootcamp) throw buildError("Bootcamp not found.", 404);
  return bootcamp;
};

export const updateBootcamp = async (id, payload = {}, deps = {}) => {
  const db = deps.prisma || prisma;
  const bootcamp = await db.bootcamp.findUnique({ where: { id } });
  if (!bootcamp) throw buildError("Bootcamp not found.", 404);

  const data = {};
  if (payload.title !== undefined || payload.name !== undefined) {
    const title = String(payload.title ?? payload.name ?? "").trim();
    if (!title) throw buildError("Bootcamp title cannot be empty.", 400);
    data.title = title;
  }
  if (payload.description !== undefined) {
    data.description = payload.description ? String(payload.description).trim() : null;
  }
  if (payload.maxApplicants !== undefined) {
    const cap = payload.maxApplicants === null ? null : Number(payload.maxApplicants);
    if (cap !== null && (!Number.isFinite(cap) || cap <= 0)) {
      throw buildError("maxApplicants must be a positive number.", 400);
    }
    data.maxApplicants = cap;
  }

  const nextStart = payload.startDate !== undefined ? payload.startDate : bootcamp.startDate;
  const nextEnd = payload.endDate !== undefined ? payload.endDate : bootcamp.endDate;
  if (payload.startDate !== undefined || payload.endDate !== undefined) {
    validateBootcampDates(nextStart, nextEnd);
    data.startDate = new Date(nextStart);
    data.endDate = new Date(nextEnd);
  }

  return await db.bootcamp.update({
    where: { id },
    data,
    include: { division: true },
  });
};

export const deleteBootcamp = async (id, deps = {}) => {
  const db = deps.prisma || prisma;
  const bootcamp = await db.bootcamp.findUnique({
    where: { id },
    include: {
      _count: { select: { enrollments: true, sessions: true, tasks: true } },
    },
  });
  if (!bootcamp) throw buildError("Bootcamp not found.", 404);

  const hasActivity =
    (bootcamp._count?.enrollments || 0) > 0 ||
    (bootcamp._count?.sessions || 0) > 0 ||
    (bootcamp._count?.tasks || 0) > 0;

  if (bootcamp.status === BOOTCAMP_STATUSES.DRAFT && !hasActivity) {
    await db.bootcamp.delete({ where: { id } });
    return { deleted: true, archived: false, id };
  }

  const archived = await db.bootcamp.update({
    where: { id },
    data: { status: BOOTCAMP_STATUSES.ARCHIVED },
    include: { division: true },
  });
  return { deleted: false, archived: true, bootcamp: archived };
};

export const updateBootcampStatus = async (id, status) => {
  const bootcamp = await prisma.bootcamp.findUnique({ where: { id } });
  if (!bootcamp) throw buildError("Bootcamp not found.", 404);

  const transitioned = transitionBootcampStatus(bootcamp, status);

  return await prisma.bootcamp.update({
    where: { id },
    data: { status: transitioned.status },
    include: { division: true },
  });
};

export const updateWeights = async (id, weights) => {
  const bootcamp = await prisma.bootcamp.findUnique({ where: { id } });
  if (!bootcamp) throw buildError("Bootcamp not found.", 404);

  const currentWeights = {
    attendance: bootcamp.attendanceWeight,
    individualTask: bootcamp.individualTaskWeight,
    groupMilestone: bootcamp.groupMilestoneWeight,
    peerReview: bootcamp.peerReviewWeight,
  };

  updateBootcampWeights({ ...bootcamp, weights: currentWeights }, weights);

  return await prisma.bootcamp.update({
    where: { id },
    data: {
      attendanceWeight: weights.attendance,
      individualTaskWeight: weights.individualTask,
      groupMilestoneWeight: weights.groupMilestone,
      peerReviewWeight: weights.peerReview,
    },
  });
};

/**
 * Screens an APPLICANT enrollment inside a transaction, grants a BOOTCAMP-scoped
 * STUDENT role assignment on acceptance (preserving GUEST), assigns empty department,
 * and creates an in-app Notification.
 */
export const screenApplicantAction = async (
  enrollmentId,
  decision,
  adminId,
  reason,
  options = {}
) => {
  const { bootcampId, prisma: db = prisma } = options;

  return await db.$transaction(async (tx) => {
    const enrollment = await tx.enrollment.findUnique({
      where: { id: enrollmentId },
      include: { user: true, bootcamp: true },
    });
    if (!enrollment) throw buildError("Enrollment not found.", 404);

    if (bootcampId && enrollment.bootcampId !== bootcampId) {
      throw buildError("Enrollment does not belong to this bootcamp.", 400);
    }

    if (enrollment.status !== "APPLICANT") {
      throw buildError("Only APPLICANT enrollments can be screened.", 400);
    }

    const screened = screenApplicant({
      enrollment: {
        ...enrollment,
        status: "APPLIED",
      },
      decision,
      adminId,
      reason,
    });

    const isAccepted = screened.status === "ENROLLED";
    const nextStatus = isAccepted ? "STUDENT" : "APPLICANT_REJECTED";

    const updatedEnrollment = await tx.enrollment.update({
      where: { id: enrollmentId },
      data: {
        status: nextStatus,
      },
      include: {
        user: true,
        bootcamp: true,
      },
    });

    if (isAccepted) {
      await tx.userRoleAssignment.upsert({
        where: {
          userId_role_scopeType_scopeId: {
            userId: enrollment.userId,
            role: "STUDENT",
            scopeType: "BOOTCAMP",
            scopeId: enrollment.bootcampId,
          },
        },
        update: {},
        create: {
          userId: enrollment.userId,
          role: "STUDENT",
          scopeType: "BOOTCAMP",
          scopeId: enrollment.bootcampId,
        },
      });

      const divisionId = enrollment.bootcamp?.divisionId;
      if (divisionId && !enrollment.user?.department) {
        await tx.user.update({
          where: { id: enrollment.userId },
          data: { department: divisionId },
        });
      }
    }

    const bootcampTitle = enrollment.bootcamp?.title || "the Bootcamp";
    await tx.notification.create({
      data: {
        userId: enrollment.userId,
        channel: "IN_APP",
        eventType: isAccepted ? "APPLICATION_ACCEPTED" : "APPLICATION_REJECTED",
        title: isAccepted ? "Application Accepted" : "Application Update",
        body: isAccepted
          ? `Congratulations! You have been admitted as a Student to ${bootcampTitle}.`
          : `Your application to ${bootcampTitle} was not accepted.${reason ? ` Reason: ${reason}` : ""}`,
        metadata: {
          bootcampId: enrollment.bootcampId,
          enrollmentId: enrollment.id,
          decision,
          ...(reason ? { reason } : {}),
        },
      },
    });

    return updatedEnrollment;
  });
};
