# ADR-0017: Scoped Role Assignment & Instructor Visibility Remediation

- **Status:** Accepted & Implemented (`2026-12-03`)
- **Date:** 2026-12-01 (Implemented 2026-12-03)
- **Extends:** [ADR-0005: Roles are Context-Scoped](0005-roles-are-context-scoped.md), [ADR-0016: API Contract Audit & Endpoint Cleanup](0016-api-contract-audit-and-cleanup.md)

---

## Context

Manual testing documented in `docs/issues.md` uncovered two critical gaps where the codebase diverges from ADR-0005's context-scoped RBAC model:

1. **Super Admin Role Assignment Does Not Persist & Lacks Scope:**
   - `frontend/src/pages/admin/AdminUsers.tsx` sends a flat `roles: string[]` array to `PUT /api/users/:id` with no `scopeType` (`GLOBAL` | `DIVISION` | `BOOTCAMP`) or `scopeId`.
   - `backend/src/modules/users/user.controller.js` (`normalizeRoles`) only accepts `["SUPER ADMIN", "ADMIN", "INSTRUCTOR", "STUDENT"]` (space-separated, omitting `DIVISION_ADMIN` and `GUEST`) and checks `updaterRoles.includes('SUPER ADMIN')` instead of `'SUPER_ADMIN'`.
   - `backend/src/modules/users/user.service.js` (`updateUser`) only updates profile fields (`fullName`, `department`, `universityId`, `telegramUsername`) and **completely ignores `updateData.roles`**, returning `200 OK` without modifying `prisma.userRole`.
   - As a result, the UI displays a success toast while the user's roles remain unchanged, and there is no way to assign a user as `INSTRUCTOR` or `DIVISION_ADMIN` for a specific bootcamp or division.

2. **Instructor Sees All Bootcamps' Sessions, Tasks, and Attendance:**
   - `InstructorSessions.tsx` and `InstructorTasks.tsx` call `sessionsService.getSessions()` and `tasksService.getTasks()` without filtering by the instructor's assigned bootcamps.
   - `InstructorAttendance.tsx` has a session dropdown, but it is populated from `sessionsService.getSessions()` across all bootcamps.
   - `backend/src/modules/sessions/session.service.js` (`getSessions`) and `backend/src/modules/tasks/task.service.js` (`getTasks`) do not scope query results to the requesting instructor's `UserRole` assignments (`scopeType = 'BOOTCAMP'`).

---

## Decision

1. **Role Assignment API & UI (`UserRole` Persistence):**
   - Fix `user.controller.js` (`normalizeRoles` and permission checks) to use canonical enum strings (`SUPER_ADMIN`, `DIVISION_ADMIN`, `INSTRUCTOR`, `STUDENT`, `GUEST`).
   - Implement `UserRole` synchronization in `user.service.js` (or dedicated `PUT /api/users/:id/roles` / `POST /api/users/:id/role-assignments` + `DELETE` endpoints) accepting `{ role, scopeType, scopeId }`:
     - `SUPER_ADMIN` requires `scopeType: 'GLOBAL'` (`scopeId: null`).
     - `DIVISION_ADMIN` requires `scopeType: 'DIVISION'` with a valid `divisionId`.
     - `INSTRUCTOR` and `STUDENT` support `scopeType: 'BOOTCAMP'` with a valid `bootcampId`.
   - Update `AdminUsers.tsx` Role Assignment modal to select both role and target scope (Global / Division / Bootcamp) and display existing scoped assignments.

2. **Instructor Scope Filtering (Backend + Frontend):**
   - On the backend, when an `INSTRUCTOR` (who is not `SUPER_ADMIN` / `DIVISION_ADMIN` for that scope) requests `GET /api/sessions` or `GET /api/tasks`, scope results to `bootcampId IN (instructor's assigned bootcampIds)` derived from `UserRole`.
   - On the frontend, add a Bootcamp filter control to `InstructorSessions.tsx` and `InstructorTasks.tsx` (matching the session filter pattern in `InstructorAttendance.tsx`) and populate bootcamp dropdowns from the instructor's assigned bootcamps.

---

## Consequences

- Role updates in `AdminUsers.tsx` persist reliably in PostgreSQL (`UserRole`) and reflect immediately on reload.
- Instructors only see and manage sessions, tasks, and attendance for bootcamps they are actually assigned to, eliminating cross-cohort noise and unauthorized-action confusion.

---

## Implementation Notes (2026-12-03)

1. **Scoped Role Assignment (`9a090e6`):**
   - `backend/src/modules/users/user.controller.js`: Replaced legacy role strings with canonical `SUPER_ADMIN`, `DIVISION_ADMIN`, `INSTRUCTOR`, `STUDENT`, and `GUEST` enum values (`normalizeRole`, `normalizeRoles`) and added `normalizeRoleAssignments` enforcing ADR-0005 scope rules (`GLOBAL` for `SUPER_ADMIN`/`GUEST`, `DIVISION` + `scopeId` for `DIVISION_ADMIN`, `BOOTCAMP` + `scopeId` for `INSTRUCTOR`/`STUDENT`).
   - `backend/src/modules/users/user.service.js`: Updated `updateUser` to validate division/bootcamp target IDs and atomically replace `UserRoleAssignment` records while returning both deduplicated `roles` and full `roleAssignments`. Fixed `getAllUsers` role filtering.
   - `backend/src/modules/users/user.routes.js`: Expanded `roleGuard` on `POST /` and `PUT /:id` to `["SUPER_ADMIN", "DIVISION_ADMIN", "ADMIN"]`, with controller-level enforcement blocking non-super-admins from assigning `SUPER_ADMIN` or `DIVISION_ADMIN`.
   - `frontend/src/pages/admin/AdminUsers.tsx` & `users.service.ts`: Updated the table and role assignment modal to display scoped badges and add/remove `{ role, scopeType, scopeId }` entries.
2. **Instructor Scope Visibility (`3549d12`):**
   - `backend/src/utils/scopeVisibility.js`: Added `resolveVisibleBootcampIds` and `applyBootcampScopeToFilters`, honoring `X-Active-Role` for multi-role users while scoping `INSTRUCTOR` queries to `UserRoleAssignment` bootcamps, `DIVISION_ADMIN` queries to division bootcamps, and `STUDENT` queries to enrolled/assigned bootcamps.
   - Wired visibility scoping into `session.controller.js` / `session.service.js` and `task.controller.js` / `task.service.js`.
   - `frontend/src/api/client.ts`: Attached `X-Active-Role` header from `localStorage.getItem('activeRole')`.
   - `frontend/src/utils/scope.ts`, `InstructorDashboard.tsx`, `InstructorSessions.tsx`, `InstructorTasks.tsx`, and `InstructorAttendance.tsx`: Scoped bootcamp dropdowns via `filterInstructorBootcamps` and added bootcamp filter controls.
