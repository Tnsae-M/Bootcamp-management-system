import type { Bootcamp, User } from '@/types';

/**
 * Filters a list of bootcamps to only those assigned to the instructor
 * (or within their division / all if SUPER_ADMIN).
 */
export function filterInstructorBootcamps(bootcamps: Bootcamp[], user: User | null): Bootcamp[] {
  if (!user) return [];

  const assignments = user.roleAssignments || [];
  const roles = (user.roles || []).map((r) => String(r).toUpperCase());

  if (
    assignments.some((a) => a.role === 'SUPER_ADMIN') ||
    roles.includes('SUPER_ADMIN') ||
    roles.includes('SUPER ADMIN')
  ) {
    return bootcamps;
  }

  const assignedBootcampIds = new Set(
    assignments
      .filter((a) => a.role === 'INSTRUCTOR' && a.scopeType === 'BOOTCAMP' && a.scopeId)
      .map((a) => a.scopeId as string)
  );

  const assignedDivisionIds = new Set(
    assignments
      .filter((a) => a.role === 'DIVISION_ADMIN' && a.scopeType === 'DIVISION' && a.scopeId)
      .map((a) => a.scopeId as string)
  );

  return bootcamps.filter(
    (bc) => assignedBootcampIds.has(bc.id) || (bc.divisionId && assignedDivisionIds.has(bc.divisionId))
  );
}
