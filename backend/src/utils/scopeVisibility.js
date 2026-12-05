import prisma from "../config/prisma.js";

const INACTIVE_STUDENT_BOOTCAMP_STATUSES = ["COMPLETED", "ARCHIVED"];

const filterOutClosedStudentBootcampIds = async (bootcampIds, db) => {
  const uniqueIds = [...new Set(bootcampIds)];
  if (uniqueIds.length === 0 || !db?.bootcamp?.findMany) {
    return uniqueIds;
  }
  const closed = await db.bootcamp.findMany({
    where: {
      id: { in: uniqueIds },
      status: { in: INACTIVE_STUDENT_BOOTCAMP_STATUSES },
    },
    select: { id: true },
  });
  const closedSet = new Set((closed || []).map((b) => b.id));
  return uniqueIds.filter((id) => !closedSet.has(id));
};

/**
 * Resolves the list of bootcampIds a requesting user is permitted to view
 * for scoped resources (sessions, tasks), or returns null if the user has
 * global visibility (SUPER_ADMIN).
 */
export const resolveVisibleBootcampIds = async (
  user,
  { activeRole = null, db = prisma } = {}
) => {
  if (!user) return [];

  let assignments = user.roleAssignments || [];
  const userId = user.id || user.userId;

  if ((!assignments || assignments.length === 0) && userId && db?.userRoleAssignment) {
    try {
      assignments = await db.userRoleAssignment.findMany({ where: { userId } });
    } catch {
      assignments = [];
    }
  }

  const normalizedActive = activeRole ? String(activeRole).trim().toUpperCase() : null;
  const roles = (user.roles || []).map((r) => String(r).trim().toUpperCase());

  const isSuperAdmin =
    assignments.some((a) => a.role === "SUPER_ADMIN") ||
    roles.includes("SUPER_ADMIN") ||
    roles.includes("SUPER ADMIN");

  if (
    isSuperAdmin &&
    (!normalizedActive ||
      normalizedActive === "SUPER_ADMIN" ||
      normalizedActive === "SUPER ADMIN")
  ) {
    return null;
  }

  if (normalizedActive === "INSTRUCTOR") {
    return [
      ...new Set(
        assignments
          .filter(
            (a) => a.role === "INSTRUCTOR" && a.scopeType === "BOOTCAMP" && a.scopeId
          )
          .map((a) => a.scopeId)
      ),
    ];
  }

  if (normalizedActive === "STUDENT") {
    const assigned = await filterOutClosedStudentBootcampIds(
      assignments
        .filter((a) => a.role === "STUDENT" && a.scopeType === "BOOTCAMP" && a.scopeId)
        .map((a) => a.scopeId),
      db
    );

    if (userId && db?.enrollment) {
      const enrollments = await db.enrollment.findMany({
        where: {
          userId,
          status: { in: ["STUDENT", "INDUCTED"] },
          bootcamp: { status: { notIn: INACTIVE_STUDENT_BOOTCAMP_STATUSES } },
        },
        select: { bootcampId: true },
      });
      assigned.push(...enrollments.map((e) => e.bootcampId));
    }
    return [...new Set(assigned)];
  }

  const divisionIds = assignments
    .filter(
      (a) => a.role === "DIVISION_ADMIN" && a.scopeType === "DIVISION" && a.scopeId
    )
    .map((a) => a.scopeId);

  const nonStudentBootcampIds = assignments
    .filter((a) => a.role !== "STUDENT" && a.scopeType === "BOOTCAMP" && a.scopeId)
    .map((a) => a.scopeId);

  const studentBootcampIds = await filterOutClosedStudentBootcampIds(
    assignments
      .filter((a) => a.role === "STUDENT" && a.scopeType === "BOOTCAMP" && a.scopeId)
      .map((a) => a.scopeId),
    db
  );

  const visible = new Set([...nonStudentBootcampIds, ...studentBootcampIds]);

  if (divisionIds.length > 0 && db?.bootcamp) {
    const divBootcamps = await db.bootcamp.findMany({
      where: { divisionId: { in: divisionIds } },
      select: { id: true },
    });
    divBootcamps.forEach((b) => visible.add(b.id));
  }

  const isInstructor =
    assignments.some((a) => a.role === "INSTRUCTOR") || roles.includes("INSTRUCTOR");

  if (!isInstructor && userId && db?.enrollment) {
    const enrollments = await db.enrollment.findMany({
      where: {
        userId,
        status: { in: ["STUDENT", "INDUCTED"] },
        bootcamp: { status: { notIn: INACTIVE_STUDENT_BOOTCAMP_STATUSES } },
      },
      select: { bootcampId: true },
    });
    enrollments.forEach((e) => visible.add(e.bootcampId));
  }

  return [...visible];
};

/**
 * Applies bootcamp visibility scoping to a Prisma `where` clause.
 * Returns { where, empty } where `empty: true` indicates no bootcamps are visible.
 */
export const applyBootcampScopeToFilters = (filters = {}, allowedBootcampIds = null) => {
  if (allowedBootcampIds === null) {
    return { where: { ...filters }, empty: false };
  }

  const allowedSet = new Set(allowedBootcampIds);

  if (filters.bootcampId) {
    if (!allowedSet.has(filters.bootcampId)) {
      return { where: { ...filters, bootcampId: "__none__" }, empty: true };
    }
    return { where: { ...filters }, empty: false };
  }

  if (allowedSet.size === 0) {
    return { where: { ...filters, bootcampId: { in: [] } }, empty: true };
  }

  return {
    where: {
      ...filters,
      bootcampId: { in: [...allowedSet] },
    },
    empty: false,
  };
};

/**
 * Resolves administrative division scope for a requesting user, honoring X-Active-Role.
 * Returns { isSuperAdmin: true, divisionIds: null } for global SUPER_ADMIN access,
 * or { isSuperAdmin: false, divisionIds: string[] } for DIVISION_ADMIN access.
 */
export const resolveAdminDivisionScope = async (
  user,
  { activeRole = null, db = prisma } = {}
) => {
  if (!user) return { isSuperAdmin: false, divisionIds: [] };

  let assignments = user.roleAssignments || [];
  const userId = user.id || user.userId;

  if ((!assignments || assignments.length === 0) && userId && db?.userRoleAssignment) {
    try {
      assignments = await db.userRoleAssignment.findMany({ where: { userId } });
    } catch {
      assignments = [];
    }
  }

  const normalizedActive = activeRole ? String(activeRole).trim().toUpperCase() : null;
  const roles = (user.roles || []).map((r) => String(r).trim().toUpperCase());

  const hasSuperAdmin =
    assignments.some((a) => a.role === "SUPER_ADMIN") ||
    roles.includes("SUPER_ADMIN") ||
    roles.includes("SUPER ADMIN");

  if (
    hasSuperAdmin &&
    (!normalizedActive ||
      normalizedActive === "SUPER_ADMIN" ||
      normalizedActive === "SUPER ADMIN")
  ) {
    return { isSuperAdmin: true, divisionIds: null };
  }

  const divisionIds = [
    ...new Set(
      assignments
        .filter(
          (a) => a.role === "DIVISION_ADMIN" && a.scopeType === "DIVISION" && a.scopeId
        )
        .map((a) => a.scopeId)
    ),
  ];

  return { isSuperAdmin: false, divisionIds };
};

/**
 * Resolves all bootcamp IDs belonging to the given division IDs.
 */
export const getDivisionBootcampIds = async (divisionIds, db = prisma) => {
  if (!divisionIds || divisionIds.length === 0 || !db?.bootcamp) {
    return [];
  }

  const bootcamps = await db.bootcamp.findMany({
    where: { divisionId: { in: divisionIds } },
    select: { id: true },
  });

  return bootcamps.map((b) => b.id);
};

/**
 * Checks whether a target User (with roleAssignments and enrollments loaded)
 * is affiliated with any of the provided divisionIds.
 */
export const isUserInDivisionScope = async (
  targetUser,
  divisionIds,
  db = prisma,
  precomputedBootcampIds = null
) => {
  if (!targetUser || !divisionIds || divisionIds.length === 0) {
    return false;
  }

  const divSet = new Set(divisionIds);
  const bootcampIds =
    precomputedBootcampIds ?? (await getDivisionBootcampIds(divisionIds, db));
  const bootcampSet = new Set(bootcampIds);

  const hasRoleAffiliation = (targetUser.roleAssignments || []).some(
    (a) =>
      (a.scopeType === "DIVISION" && a.scopeId && divSet.has(a.scopeId)) ||
      (a.scopeType === "BOOTCAMP" && a.scopeId && bootcampSet.has(a.scopeId))
  );

  if (hasRoleAffiliation) return true;

  return (targetUser.enrollments || []).some(
    (e) => e.bootcampId && bootcampSet.has(e.bootcampId)
  );
};
