import prisma from "../config/prisma.js";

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
    const assigned = assignments
      .filter((a) => a.role === "STUDENT" && a.scopeType === "BOOTCAMP" && a.scopeId)
      .map((a) => a.scopeId);

    if (userId && db?.enrollment) {
      const enrollments = await db.enrollment.findMany({
        where: { userId, status: { in: ["STUDENT", "INDUCTED"] } },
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

  const visible = new Set(
    assignments
      .filter((a) => a.scopeType === "BOOTCAMP" && a.scopeId)
      .map((a) => a.scopeId)
  );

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
      where: { userId, status: { in: ["STUDENT", "INDUCTED"] } },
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
