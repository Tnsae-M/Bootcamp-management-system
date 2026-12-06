import type { Bootcamp, Enrollment, ScopeType, User, UserRoleAssignment } from '@/types';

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

/**
 * Returns null when SUPER_ADMIN is active (global access), or the Division IDs
 * managed by the active DIVISION_ADMIN.
 */
export function getAdminDivisionIds(
  user: User | null,
  activeRole?: string | null
): string[] | null {
  if (!user) return [];

  const assignments = user.roleAssignments || [];
  const roles = (user.roles || []).map((r) => String(r).toUpperCase());
  const normalizedActive = activeRole ? String(activeRole).trim().toUpperCase() : null;

  const hasSuperAdmin =
    assignments.some((a) => a.role === 'SUPER_ADMIN') ||
    roles.includes('SUPER_ADMIN') ||
    roles.includes('SUPER ADMIN');

  if (
    hasSuperAdmin &&
    (!normalizedActive ||
      normalizedActive === 'SUPER_ADMIN' ||
      normalizedActive === 'SUPER ADMIN')
  ) {
    return null;
  }

  return Array.from(
    new Set(
      assignments
        .filter((a) => a.role === 'DIVISION_ADMIN' && a.scopeType === 'DIVISION' && a.scopeId)
        .map((a) => a.scopeId as string)
    )
  );
}

/**
 * Filters Bootcamps to the active Division Admin's Division(s),
 * or returns all Bootcamps when SUPER_ADMIN is active.
 */
export function filterAdminBootcamps(
  bootcamps: Bootcamp[],
  user: User | null,
  activeRole?: string | null
): Bootcamp[] {
  const divisionIds = getAdminDivisionIds(user, activeRole);
  if (divisionIds === null) return bootcamps;
  const divisionSet = new Set(divisionIds);
  return bootcamps.filter((bc) => bc.divisionId && divisionSet.has(bc.divisionId));
}

/**
 * Filters Divisions to those managed by the active Division Admin,
 * or returns all Divisions when SUPER_ADMIN is active.
 */
export function filterAdminDivisions<T extends { id: string }>(
  divisions: T[],
  user: User | null,
  activeRole?: string | null
): T[] {
  const divisionIds = getAdminDivisionIds(user, activeRole);
  if (divisionIds === null) return divisions;
  const divisionSet = new Set(divisionIds);
  return divisions.filter((d) => divisionSet.has(d.id));
}

/**
 * Computes scoped divisions and whether the division selector should be locked
 * to a single division for a Division Admin.
 */
export function getDivisionSelectorState<T extends { id: string }>(
  divisions: T[],
  user: User | null,
  activeRole?: string | null
): {
  scopedDivisions: T[];
  lockedDivisionId: string | null;
  isLocked: boolean;
} {
  const adminDivisionIds = getAdminDivisionIds(user, activeRole);
  if (adminDivisionIds === null) {
    return {
      scopedDivisions: divisions,
      lockedDivisionId: null,
      isLocked: false,
    };
  }

  const scopedDivisions = filterAdminDivisions(divisions, user, activeRole);
  const lockedDivisionId =
    adminDivisionIds.length === 1
      ? scopedDivisions[0]?.id || adminDivisionIds[0]
      : null;

  return {
    scopedDivisions,
    lockedDivisionId,
    isLocked: lockedDivisionId !== null,
  };
}

/**
 * Determines whether the active admin can add/remove a given Role Assignment.
 */
export function canDivisionAdminManageAssignment(
  assignment: Pick<UserRoleAssignment, 'role' | 'scopeType' | 'scopeId'>,
  managedBootcampIds: Set<string>,
  isSuperAdminActive: boolean
): boolean {
  if (isSuperAdminActive) return true;
  const roleUpper = String(assignment.role || '').toUpperCase();
  const scopeUpper = String(assignment.scopeType || '').toUpperCase();
  return (
    (roleUpper === 'INSTRUCTOR' || roleUpper === 'STUDENT') &&
    scopeUpper === 'BOOTCAMP' &&
    Boolean(assignment.scopeId && managedBootcampIds.has(assignment.scopeId))
  );
}

const INACTIVE_STUDENT_BOOTCAMP_STATUSES = new Set(['COMPLETED', 'ARCHIVED']);
const ACTIVE_STUDENT_ENROLLMENT_STATUSES = new Set(['STUDENT', 'INDUCTED']);

/**
 * Filters Student enrollments to active STUDENT/INDUCTED cohorts whose
 * Bootcamp is neither COMPLETED nor ARCHIVED. Never falls back to rejected/dropped rows.
 */
export function filterActiveStudentEnrollments(enrollments: Enrollment[]): Enrollment[] {
  return enrollments.filter((enr) => {
    const enrStatus = String(enr.status || '').toUpperCase();
    if (!ACTIVE_STUDENT_ENROLLMENT_STATUSES.has(enrStatus)) return false;
    const bcStatus = String(enr.bootcamp?.status || '').toUpperCase();
    return !INACTIVE_STUDENT_BOOTCAMP_STATUSES.has(bcStatus);
  });
}

/**
 * Filters Guest Bootcamp catalogue to only Bootcamps currently OPEN for applications.
 */
export function filterOpenGuestBootcamps(bootcamps: Bootcamp[]): Bootcamp[] {
  return bootcamps.filter((bc) => String(bc.status || '').toUpperCase() === 'OPEN');
}

/**
 * Returns the canonical ADR-0005 scope type required for a given role.
 */
export function getRequiredScopeType(role: string): ScopeType {
  const upper = String(role || '').trim().toUpperCase();
  if (upper === 'DIVISION_ADMIN' || upper === 'DIVISION_MEMBER') return 'DIVISION';
  if (upper === 'INSTRUCTOR' || upper === 'STUDENT') return 'BOOTCAMP';
  return 'GLOBAL';
}

/**
 * Validates and merges a pending role builder selection into an assignment list.
 * Returns `{ assignments, added }` on success, or `{ assignments, added: false, error }`.
 */
export function mergePendingRoleAssignment(
  existing: UserRoleAssignment[],
  draftRole: string,
  draftScopeId: string
): { assignments: UserRoleAssignment[]; added: boolean; error?: string } {
  const role = String(draftRole || '').trim().toUpperCase();
  if (!role) {
    return { assignments: existing, added: false };
  }

  const scopeType = getRequiredScopeType(role);
  const scopeId = scopeType === 'GLOBAL' ? null : String(draftScopeId || '').trim() || null;

  if ((scopeType === 'DIVISION' || scopeType === 'BOOTCAMP') && !scopeId) {
    return {
      assignments: existing,
      added: false,
      error: `Please select a target ${scopeType.toLowerCase()} for ${role.replace(/_/g, ' ')}`,
    };
  }

  const duplicate = existing.some(
    (a) =>
      String(a.role || '').toUpperCase() === role &&
      String(a.scopeType || '').toUpperCase() === scopeType &&
      (a.scopeId || null) === scopeId
  );

  if (duplicate) {
    return { assignments: existing, added: false };
  }

  return {
    assignments: [...existing, { role, scopeType, scopeId }],
    added: true,
  };
}

/**
 * Normalizes a Telegram username (stripping leading `@` and whitespace) into a `https://t.me/` URL.
 */
export function buildTelegramUrl(username?: string | null): string | null {
  const cleaned = String(username || '').trim().replace(/^@+/, '');
  return cleaned ? `https://t.me/${cleaned}` : null;
}
