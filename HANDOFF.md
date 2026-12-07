# CSEC-ASTU Bootcamp Management System (BMS) — Agent Handoff Document

**Generated:** 2026-12-06  
**Project Workspace:** `c:/web_dev_files/Bootcamp-management-system`  
**Current State:** Backend 100% migrated to PostgreSQL & Prisma (`DIVISION_MEMBER` migration `20261205172230_add_division_member_role` applied); **Spec [#1](https://github.com/Tnsae-M/Bootcamp-management-system/issues/1) and all 9 sub-issues ([#2–#10](https://github.com/Tnsae-M/Bootcamp-management-system/issues/1)), two-axis `/code-review` fixes, division name updates (`7d7f6e9`), backend Prisma/middleware hardening & tests (`655245b`, 24 backend test files), the frontend responsive design audit ([`docs/responsive-design-research.md`](docs/responsive-design-research.md)), and the Super Admin scoped role assignment + `GUEST` `activeRole` promotion fix (`881f854`) are complete on branch `feat/spec-1-stabilization`.** Verification: backend Vitest (**183/183 across 22 suites** at `3127b74`), frontend Vitest (**58/58 across 6 suites** at `881f854`), `tsc --noEmit` (**0 errors** at `881f854`), and `vite build` (passing at `3127b74`). Clean unseeded E2E DB `csec_bms_clean` is migrated with `SUPER_ADMIN` seeded, and [`docs/issues.md`](docs/issues.md) tracks 5 open issues. Remaining open items: E2E interactive verification & merge to `main`, frontend responsive design remediation, open `docs/issues.md` fixes, Backend TypeScript migration (ADR-0014), and deployment prep.

---

## 1. Project Overview & Ubiquitous Language

The **CSEC-ASTU Bootcamp Management System (BMS)** is the centralized management platform engineered for the Computer Science & Engineering Club at Adama Science and Technology University (ASTU). It manages specialized division bootcamps (Competitive Programming, Cybersecurity, Development, Data Science), cohort lifecycle phases, dynamic session attendance PIN verification, deliverable submissions, and computes transparent graduation induction using a multi-signal evaluation model.

### Ubiquitous Language Key Terms

- **Division:** Specialization academic pillar (e.g., Development, Cybersecurity, CP, AI).
- **Bootcamp / Cohort:** Training program with specific dates and 6-phase lifecycle: `DRAFT` ➔ `OPEN` ➔ `SCREENING` ➔ `ACTIVE` ➔ `COMPLETED` ➔ `ARCHIVED`.
- **Induction Signals (4-Signal Model):**
  1. *Attendance Integrity* (default 30% weight): Validated PIN check-in during active session windows.
  2. *Task Rigor & Completion* (default 40% weight): Laboratory solutions turn-in rate.
  3. *Grading Mastery* (Average Score): Mean evaluation points awarded by instructors.
  4. *Capstone Milestones & Peer Review* (default 20% weight + 10% peer): Team milestones and peer feedback.
  - *Threshold:* Students achieving $\ge 75\%$ aggregate index are inducted into CSEC.
- **Roles:** `SUPER_ADMIN`, `DIVISION_ADMIN`, `DIVISION_MEMBER`, `INSTRUCTOR`, `STUDENT`, `GUEST` ([ADR-0018](docs/adr/0018-division-member-and-guest-role-retention.md)).

---

## 2. Architecture & Decision Records (ADRs)

Consult the ratified ADR documents:

- [ADR-0010: Frontend State Management RTK](docs/adr/0010-frontend-state-management-rtk.md) — Redux Toolkit + Axios client + typed async thunks.
- [ADR-0011: Frontend Route Partitioning by Role](docs/adr/0011-frontend-route-partitioning-by-role.md) — Role-partitioned portals (`/dashboard/:role/*`) with active role switching for multi-role users.
- [ADR-0012: Hybrid Auth httpOnly Cookies](docs/adr/0012-hybrid-auth-httponly-cookies.md) — Short-lived Bearer access token in memory + `httpOnly`, `SameSite=Lax` refresh cookie with automatic silent refresh queue.
- [ADR-0013: Two-Tier UI Deep Primitives](docs/adr/0013-two-tier-ui-deep-primitives.md) — Tier 1 (shadcn/radix base) + Tier 2 (deep domain primitives hiding domain status maps and token logic).
- [ADR-0014: Backend TypeScript Migration](docs/adr/0014-backend-typescript-migration.md) — Complete migration of all backend source files from JavaScript (`.js`) to TypeScript (`.ts`/`.tsx`) for end-to-end type safety, shared type contracts with the frontend, improved IDE intellisense, and elimination of runtime type errors across all modules (`auth`, `users`, `bootcamps`, `sessions`, `attendance`, `enrollments`, `tasks`, `submissions`, `progress`, `reports`, `groups`, `resources`, `audit`). Prisma-generated types serve as the single source of truth for all database entity shapes.
- [ADR-0015: Frontend ↔ Backend Route Alignment Audit](docs/adr/0015-frontend-backend-route-alignment-audit.md) — Full cross-reference of every frontend service call against every registered backend route. Identified 12 guaranteed 404 routes (wrong method, wrong path, non-existent endpoint), 6 missing frontend service files (progress, resources, notifications, audit, feedback, induction), 4 role-guard string case mismatches, and an ADR-0012 violation where the access token is persisted to `localStorage` instead of kept in memory.
- [ADR-0016: API Contract Audit & Endpoint Cleanup](docs/adr/0016-api-contract-audit-and-cleanup.md) — Follow-up contract audit classifying broken 404 endpoints that need replacing (`resourcesService`, `projectsService`), redundant backend aliases not needed (`POST /attendance/`, `POST /enrollments/`, `GET /auth/verify/:token`, `POST /divisions/:divisionId/bootcamps`), dead frontend methods (`notificationsService.markAllAsRead`), and missing `authGuard` / lowercase `roleGuard` issues.
- [ADR-0017: Scoped Role Assignment & Instructor Visibility](docs/adr/0017-scoped-role-assignment-and-instructor-visibility.md) — Implemented remediation for `user.service.js` persisting `UserRoleAssignment` updates, canonical role normalization, ADR-0005 `scopeType`/`scopeId` management in `AdminUsers.tsx`, and instructor-scoped sessions/tasks/attendance views.
- [ADR-0018: `DIVISION_MEMBER` Role in Schema and `GUEST` Role Retention on Admission](docs/adr/0018-division-member-and-guest-role-retention.md) — Accepted decision adding `DIVISION_MEMBER` to Prisma `enum Role` (without a 5th portal in v1) and retaining `GUEST` alongside `STUDENT` on admission with `activeRole` auto-promotion.
- [UI/UX Improvement Plan (Livery-Adapted)](docs/ui-ux-improvement-plan.md) — Structure, motion, 8px radii, 4px grid, and direct voice adapted from Udemy design kit while preserving CSEC-ASTU brand colors (`#2563eb` / `#3b82f6`).
- [Responsive Design Research & Audit](docs/responsive-design-research.md) — Primary-source audit of `frontend/` across laptop (`1024px–1440px`), mobile (`<640px`/`<768px`), and tablet (`640px–1023px`) viewports, with prioritized P0–P2 remediation tasks.
- [Division Names Research](docs/division-names-research.md) — Alignment of division naming across seed data, landing page, and documentation.

---

## 3. Directory Structure & Key Modules

### Backend (`/backend`)

- `src/app.js`: Express app with CORS (`credentials: true`, whitelist ports 3000 & 5173), `cookie-parser`, JSON parsing, error middleware. All endpoints mounted at `/api`.
- `src/routes/index.js`: Mounted module routers (`/auth`, `/users`, `/divisions`, `/bootcamps`, `/sessions`, `/attendance`, `/enrollments`, `/tasks`, `/submissions`, `/progress`, `/reports`, `/groups`, `/resources`, `/audit`, `/feedback`, `/induction`, `/notifications`, `/projects`, `/scoring`).
- `src/modules/auth/`: Hybrid auth implementation returning sanitized user with `roles` array and tokens.
- `src/modules/`: 100% PostgreSQL via Prisma ORM. Mongoose completely purged (`mongoose` removed from `package.json`, 16 legacy `*.model.js` files deleted).
- `prisma/schema.prisma`: Comprehensive schema definitions for PostgreSQL (`csec_bms_db`).
- `tests/`: 24 Vitest test files (`183/183` across 22 suites verified at `3127b74`, plus `prisma.config.test.js` & `validate.middleware.test.js` committed in `655245b`).

### Frontend (`/frontend`)

- `src/api/client.ts`: Axios instance with `withCredentials: true`, Bearer interceptor, `X-Active-Role` header, and 401 automatic silent refresh retry queue.
- `src/app/store.ts`: Redux Toolkit store with slices (`auth`, `bootcamps`, `sessions`, `tasks`, `attendance`, `groups`, `enrollments`, `reports`, `feedback`, `ui`).
- `src/config/navigation.ts`: Declarative navigation seam providing per-role navigation trees (`getNavForRole`, `getDashboardRoot`, `superAdminNav` vs. `divisionAdminNav`).
- `src/components/ui/`: Tier 1 primitives (`Button`, `Input`, `Textarea`, `Card`, `Skeleton`, `FormField`, `Badge`, `Modal`, `EmptyState`, `Separator`).
- `src/components/common/`: Tier 2 deep domain primitives (`Logo`, `PageHeader`, `StatusBadge`, `StatGrid`, `DataTable`).
- `src/components/admin/` & `src/components/student/`: Feature components (`AdminInductionPanel`, `AdminSessionList`, `ApplicantActionCell`, `EnrollmentScreeningList`, `StudentSessionSchedule`).
- `src/components/layout/`: `Sidebar` (collapsible 256px $\leftrightarrow$ 60px), `Navbar` (72px bar with multi-role switcher, Bell & Profile links), `DashboardLayout`, and `ProtectedRoute`.
- `src/pages/`:
  - Public/Auth: `LandingPage`, `LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage`, `NotFoundPage`.
  - Guest (`/dashboard/guest/*`): `GuestDashboard`, `GuestApplications`, `GuestProfile`.
  - Student (`/dashboard/student/*`): `StudentDashboard`, `StudentBootcamps`, `StudentBootcampDetail`, `StudentSessions`, `StudentTasks`, `StudentProgress`, `StudentGroups`, `StudentResources`, `StudentNotifications`.
  - Instructor (`/dashboard/instructor/*`): `InstructorDashboard`, `InstructorSessions`, `InstructorTasks`, `InstructorSubmissions`, `InstructorAttendance`, `InstructorGroups`, `InstructorResources`, `InstructorNotifications`.
  - Admin (`/dashboard/admin/*`): `AdminDashboard`, `AdminDivisions`, `AdminBootcamps`, `AdminBootcampDetail`, `AdminSessions`, `AdminUsers`, `AdminEnrollments`, `AdminInduction`, `AdminReports`, `AdminAuditLog`, `AdminNotifications`.
- `src/tests/`: 6 Vitest frontend test suites (`authSlice.test.ts`, `induction.test.tsx`, `navigation.test.ts`, `scope.test.ts`, `uiShell.test.tsx`, `utils.test.ts`; 58 tests passing).

---

## 4. How to Run & Verify

### Running Tests

#### Backend Test Suite (24 test files; 183 tests baseline at `3127b74`)

```powershell
Set-Location c:/web_dev_files/Bootcamp-management-system/backend
npx vitest run
```

#### Frontend Test Suite (58 tests across 6 suites)

```powershell
Set-Location c:/web_dev_files/Bootcamp-management-system/frontend
npx vitest run
```

#### Frontend Typecheck (tsc)

```powershell
npm run lint --prefix c:/web_dev_files/Bootcamp-management-system/frontend
```

#### Frontend Production Build

```powershell
npm run build --prefix c:/web_dev_files/Bootcamp-management-system/frontend
```

### Running Development Servers

#### Backend (Port 5000)

```powershell
cd c:/web_dev_files/Bootcamp-management-system/backend
npm run dev
```

#### Frontend (Port 3000)

```powershell
cd c:/web_dev_files/Bootcamp-management-system/frontend
npm run dev
```

---

## 5. Seeded Test Data & Role Accounts

The database is seeded (`npm run seed --prefix backend`) with realistic datasets covering all 4 academic divisions, all 6 bootcamp lifecycle phases, session attendance PIN verification, deliverables, capstone squads, and induction decisions:

| Role | Account Email | Password | Scope & Notes |
| :--- | :--- | :--- | :--- |
| **SUPER_ADMIN** | `tinsae.melkamu.tk@gmail.com` | `Admin123!` | GLOBAL scope — Full system administrative access, audit logs, reports |
| **DIVISION_ADMIN** | `dev.admin@csec.astu.edu.et` | `Admin123!` | Development Division Head |
| **DIVISION_ADMIN** | `cyber.admin@csec.astu.edu.et` | `Admin123!` | Cybersecurity Division Head (Reviews Session proposals) |
| **DIVISION_ADMIN** | `cp.admin@csec.astu.edu.et` | `Admin123!` | Competitive Programming Division Head |
| **DIVISION_ADMIN** | `ai.admin@csec.astu.edu.et` | `Admin123!` | Data Science Division Head |
| **INSTRUCTOR** | `cyber.instructor@csec.astu.edu.et` | `Password123!` | Cybersecurity Lead (manages active sessions, grading, PIN) |
| **INSTRUCTOR** | `instructor@csec.astu.edu.et` | `Password123!` | Web Development Lead |
| **INSTRUCTOR** | `cp.instructor@csec.astu.edu.et` | `Password123!` | Competitive Programming Coach |
| **STUDENT** | `student@csec.astu.edu.et` | `Password123!` | Abebe Bikila — Squad leader, active in Cyber & Web (ready to enter live PIN!) |
| **STUDENT** | `selam.student@csec.astu.edu.et` | `Password123!` | Selamawit Tadesse — Top rank (94.2%), Inducted 2025, active in 2026 |
| **STUDENT** | `kidus.student@csec.astu.edu.et` | `Password123!` | Kidus Yohannes — Active in Cyber |
| **STUDENT** | `meron.student@csec.astu.edu.et` | `Password123!` | Meron Hailu — Active in Cyber |
| **STUDENT** | `yared.student@csec.astu.edu.et` | `Password123!` | Yared Alemu — Cohort 2025 `NOT_INDUCTED` (<75% threshold demo) |
| **GUEST** | `applicant@csec.astu.edu.et` | `Password123!` | Chaltu Desta — Pending applicant in Web Dev 2026 |
| **GUEST** | `rejected.applicant@csec.astu.edu.et` | `Password123!` | Dawit Mengistu — Rejected applicant status demo |
| **GUEST** | `new.guest@csec.astu.edu.et` | `Password123!` | Helen Berhanu — Clean guest with no applications submitted |

### Live Attendance PIN Demo

- **Bootcamp:** Cybersecurity & Defense Bootcamp 2026 (`ACTIVE`)
- **Session:** *Session 2: Web App Penetration Testing & OWASP Top 10* (`APPROVED`, active window)
- **Active PIN Code:** `749201`
- **Verification Flow:** Log in as `student@csec.astu.edu.et` $\rightarrow$ Navigate to Student Sessions $\rightarrow$ Enter PIN `749201` to record attendance as `PRESENT`.

---

## 6. Recent Work & Bug Fixes (Latest Session)

1. **Database Seeding:**
   - Expanded `backend/prisma/seed.js` with comprehensive mock data covering 4 divisions, 6 bootcamps, capstone squad (*CyberDefenders Squad Alpha*), peer reviews, resources, notifications, and 4-signal induction records.
2. **Database Cleanup Audit (Mongoose $\rightarrow$ PostgreSQL/Prisma):**
   - Audited all modules and eliminated all 16 legacy `*.model.js` files.
   - Migrated `users`, `audit`, `progress`, `reports`, `resources`, `enrollments`, and `projects` modules to Prisma ORM.
   - Removed `mongoose` dependency from `backend/package.json` and legacy `MONGODB_URL` from `.env`.
   - Updated `enrollment.service.test.js` to test Prisma transactions.
3. **Frontend & Backend Communication Alignment:**
   - Resolved port 3000 dev server to port 5000 backend routing.
   - Configured Vite proxy and Axios `apiClient` to preserve the `/api` prefix expected by Express.
4. **Auth & Role Pipeline Fixes:**
   - Updated `auth.service.js` to return `roles` in `loginUser` and `currentUser` responses so the frontend `authSlice` receives the user's role array.
5. **Admin Table Key & Rendering Polish:**
   - Fixed missing `<tr>` key warning in `AdminUsers.tsx` with fallback keys (`u.id || u._id || userIdx`).
   - Deduplicated role tags in `<StatusBadge>` mapping with unique composite keys (`${u.id}-${r}-${roleIdx}`).
   - Enhanced `user.service.js` to return `id`, `_id`, `fullName`, `name`, `universityId`, `department`, and deduplicated `roles`.
6. **UI/UX Improvement Plan:**
   - Formulated [docs/ui-ux-improvement-plan.md](docs/ui-ux-improvement-plan.md) adapting the Udemy Livery design kit (neutral dark surfaces, 8px default radii, 4px spacing rhythm, 250ms transitions, conversational microcopy) while maintaining CSEC-ASTU Electric Blue brand identity.
7. **Postman Test Cases (`POSTMAN_TEST_CASES.md`):**
   - Created [POSTMAN_TEST_CASES.md](POSTMAN_TEST_CASES.md) at the root with 90+ test cases covering all 17 backend modules, all seeded credentials and hardcoded IDs filled in directly, and a 404 diagnostic checklist.
8. **Frontend ↔ Backend Route Alignment Audit (ADR-0015):**
   - Full cross-reference of every frontend service call against every registered backend route.
   - Identified 12 guaranteed 404s, 6 missing frontend service files, 4 role-guard string case mismatches, and an ADR-0012 violation (`localStorage` token storage).
   - Full findings in [docs/adr/0015-frontend-backend-route-alignment-audit.md](docs/adr/0015-frontend-backend-route-alignment-audit.md).
9. **12 Frontend Service Fixes (C-1 → C-12):**
   - `bootcamps.service.ts` — Removed `updateBootcamp` (`PUT /bootcamps/:id` has no backend route).
   - `sessions.service.ts` — `createSession` → `POST /sessions/propose`; `updateSessionStatus` removed and replaced with `approveSession`, `rejectSession`, `cancelSession`; `getSessionsByBootcamp` corrected to path-param `GET /sessions/bootcamp/:id`.
   - `attendance.service.ts` — `getRecords()` split into `getMyAttendance()` + `getSessionAttendance(sessionId)`; `overrideAttendance` corrected to `POST /attendance/override` with `{ sessionId, userId, status, overrideNote }`.
   - `submissions.service.ts` — `getSubmissions` split into `getMySubmissions()` + `getSubmissionsByTask(taskId)`; `submit()` → `POST /submissions` with `taskId` in body; `grade()` changed from `PUT` to `POST`; `returnSubmission()` added.
   - `groups.service.ts` — `getGroupsByBootcamp` → `GET /groups/bootcamp/:bootcampId`; `removeMember` commented out (no backend route).
   - `users.service.ts` — `updateRoles` → `PUT /users/:id` with `{ roles }` in body.
10. **API Contract Audit & Student/Task/Feedback Fixes (ADR-0016, 2026-11-28):**
    - `StudentSessions.tsx` — Replaced removed `attendanceService.getRecords()` with `attendanceService.getMyAttendance()` in `loadSessionsData` and `handlePinSubmit` (fixed synchronous `TypeError` that blocked session rendering).
    - `StudentTasks.tsx` — Replaced removed `submissionsService.getSubmissions()` with `submissionsService.getMySubmissions()` in `loadTasksData` and `handleSubmitWork` (fixed synchronous `TypeError` that blocked task rendering).
    - `tasks.service.ts` — Fixed `getTasks()` query parameters from `bootcamp` / `session` to `bootcampId` / `type` to match `task.controller.js`.
    - `services/index.ts` (`feedbackService`) — Aligned `getFeedback` (`GET /feedback/session/${sessionId}`), `submitFeedback` (`POST /feedback/session` with `{ sessionId, ...payload }`), and added `submitPeerReview` (`POST /feedback/peer-review`).
    - Documented remaining contract mismatches, redundant backend aliases, and dead endpoints in [docs/adr/0016-api-contract-audit-and-cleanup.md](docs/adr/0016-api-contract-audit-and-cleanup.md).
11. **Priority 1 API Contract Remediation Completed (2026-11-28):**
    - Fixed all remaining broken frontend call sites (`attendanceSlice.ts`, `InstructorAttendance.tsx`, `InstructorDashboard.tsx`, `InstructorSubmissions.tsx`, `InstructorGroups.tsx`).
    - Aligned `resourcesService` and `projectsService` in `services/index.ts`, replaced `notificationsService.markAllAsRead` dead route with `markAsRead` fan-out, and added `inductionService`.
    - Added `DELETE /api/groups/:id/members/:userId` (`group.service.js`, `group.controller.js`, `group.routes.js`) and re-enabled `groupsService.removeMember`.
    - Added missing `authGuard` on `division.route.js`, standardized `roleGuard` strings to uppercase (`division.route.js`, `report.route.js`, `resource.routes.js`, `project.routes.js`), and removed redundant backend aliases (`POST /attendance/`, `POST /enrollments/`, `GET /auth/verify/:token`, `POST /divisions/:divisionId/bootcamps`).
12. **ADR-0012 Security / Auth Audit Completed (2026-11-30):**
    - Removed all `localStorage` access token reads/writes from `frontend/src/api/client.ts`, `authSlice.ts`, and `auth.service.ts`.
    - Access tokens are now stored strictly in module-level memory (`getAccessToken` / `setAccessToken` in `client.ts`) and Redux state, while page reloads re-hydrate via the `httpOnly` `refreshToken` cookie on `POST /api/auth/refresh`.
13. **UI/UX & `docs/issues.md` Fixes Completed (2026-11-30):**
    - `components/ui/button.tsx` — Added `Slot.Root` from `radix-ui` and fixed `aschild` → `asChild`, resolving all 12 `tsc` errors and React DOM warnings (`tsc --noEmit`: 0 errors; `vite build`: passing).
    - `main.tsx` — Configured `duration={4000}` on Sonner `<Toaster />` for automatic toast dismissal (`closeButton` still needs removal if `×` button is unwanted).
    - `components/common/StatGrid.tsx` — Removed description text from stat cards for minimal overview cards (title, value, icon).
    - `components/layout/Navbar.tsx` — Added distinct bar styling (`bg-[var(--card)]/95 backdrop-blur-sm shadow-xs px-4 md:px-6`).
    - `index.css` — Set `--radius: 0.5rem` (8px default radius per Phase 1).
    - `StudentBootcamps.tsx` — Removed redundant `"View Sessions"` and `"Track Progress"` footer buttons.
    - `StudentDashboard.tsx` — Removed standalone Quick Attendance Check-in card (attendance remains per-session).
14. **High-Priority `docs/issues.md` & ADR-0017 Remediation Completed (2026-12-03):**
    - **Layout, Toast & Startup `401` Fix (`715baec`):** Updated `DashboardLayout.tsx` main padding (`px-4 pb-6 pt-20 md:px-6 md:pb-8 md:pt-[88px]`) so headers clear the fixed navbar; removed `closeButton` from `<Toaster />` in `main.tsx`; added `GET /api/auth/session` (`auth.controller.js`, `auth.routes.js`), preserved `roles` in `refreshAccessToken` (`auth.service.js`), and updated `fetchCurrentUser` (`authSlice.ts`, `auth.service.ts`) to hydrate via `/auth/session` when no in-memory token exists (eliminating startup `401` console noise).
    - **Super Admin Scoped Role Assignment (`9a090e6`, ADR-0017):** Updated `user.controller.js`, `user.service.js`, and `user.routes.js` to normalize canonical role enums (`SUPER_ADMIN`, `DIVISION_ADMIN`, `INSTRUCTOR`, `STUDENT`, `GUEST`), validate ADR-0005 `scopeType`/`scopeId` targets, and persist `UserRoleAssignment` records in `updateUser`; updated `users.service.ts` and `AdminUsers.tsx` with scoped role badges and an assignment builder modal (`GLOBAL` / `DIVISION` / `BOOTCAMP`). Added `backend/tests/user.roles.test.js` (6 tests).
    - **Instructor Scope Filtering & UI Filters (`3549d12`, ADR-0017):** Added `backend/src/utils/scopeVisibility.js` and scoped `session.service.js` / `session.controller.js` and `task.service.js` / `task.controller.js` to the requester's visible bootcamps (supporting `X-Active-Role` header from `frontend/src/api/client.ts`); added `frontend/src/utils/scope.ts` (`filterInstructorBootcamps`) and bootcamp filters across `InstructorDashboard.tsx`, `InstructorSessions.tsx`, `InstructorTasks.tsx`, and `InstructorAttendance.tsx`. Added `backend/tests/scope.visibility.test.js` (4 tests) and `frontend/src/tests/scope.test.ts` (2 tests).
    - **Guest Profile Self-Edit (`0d8060f`):** Added `updateMyProfile` (`PUT`/`PATCH /api/auth/me`) in `auth.service.js`, `auth.controller.js`, and `auth.routes.js`, wired `updateProfile` in `auth.service.ts` and `authSlice.ts`, and replaced the password change card in `GuestProfile.tsx` with per-field inline edit icons (`fullName`, `email`, `universityId`, `department`, `telegramUsername`). Added `backend/tests/auth.profile.test.js` (3 tests).
    - **Student Bootcamps ↔ Sessions & Session-Scoped PIN (`6d70525`):** Added `"Open Cohort Sessions"` linking from `StudentBootcamps.tsx` to `/dashboard/student/sessions?bootcampId=...`, added bootcamp filtering, a target session selector in the Attendance PIN card, and per-session `"Check In"` buttons in `StudentSessions.tsx`, enforced required `sessionId` in `attendance.service.ts` / `attendanceSlice.ts` / `attendance.service.js`, and added `bootcamp` metadata to `types/session.ts`.
    - **Admin Division & Bootcamp Actions (`ba53c71`):** Added `PUT`/`DELETE /api/bootcamps/:id` (`bootcamp.service.js`, `bootcamp.controller.js`, `bootcamp.route.js`), 404 guard in `division.service.js` `deleteDivision`, `updateDivision`/`deleteDivision` in `divisions.service.ts`, `updateBootcamp`/`deleteBootcamp` in `bootcamps.service.ts`, and Details/Edit/Archive(or Delete) modals and actions on `AdminDivisions.tsx` and `AdminBootcamps.tsx` cards.
15. **Livery-Adapted UI/UX Polish — Phases 1–4 (2026-12-04):**
    - **Design Tokens & Motion (`index.css`):** Added `--surface`, `--surface-alt`, `--primary-hover`, `--border-subtle`, untinted `--shadow-soft`/`--shadow-card`/`--shadow-floating` tokens, balanced heading/paragraph wrapping, custom dark scrollbars, `animate-bms-float`, and `prefers-reduced-motion` support.
    - **Tier 1 Primitives:** Redesigned `card.tsx` (`rounded-2xl`, untinted shadows, smooth hover elevation, cleaner header/content rhythm), `button.tsx` (`rounded-lg`, `primary-hover`, subtle press feedback), `input.tsx` & `textarea.tsx` (`rounded-lg`, `h-10`, clean focus ring), `modal.tsx` (`rounded-2xl`, `max-h-[90vh]`, floating shadow), `badge.tsx` (4px compact pills with dark-mode-compatible translucent semantic tints), and `empty-state.tsx` (dashed card container).
    - **Tier 2 & Layout:** Updated `StatusBadge.tsx` (matching Lucide micro-icons and `RETURNED`/`ADMIN` mappings), `StatGrid.tsx` (clean `p-5` KPI cards matching `docs/images/ui ux inspiration dashboard.png`), `PageHeader.tsx`, `DataTable.tsx`, `DashboardLayout.tsx` (`max-w-[1340px]` centered container), `Sidebar.tsx`, plus `animate-bms-float` on live PIN modal (`InstructorSessions.tsx`) and induction index badge (`StudentProgress.tsx`).
16. **Issue Feasibility Audit, Domain Refinement, Spec & Ticket Graph (2026-12-05):**
    - Verified all 26 manual-testing findings in [`docs/issues-feasibility-research.md`](docs/issues-feasibility-research.md) against [`docs/issues.md`](docs/issues.md).
    - Resolved all design, RBAC, and domain decisions via `/grill-with-docs`: updated **Guest** in [`GLOSSARY.md`](GLOSSARY.md) and recorded [`docs/adr/0018-division-member-and-guest-role-retention.md`](docs/adr/0018-division-member-and-guest-role-retention.md).
    - Published and executed Spec [#1](https://github.com/Tnsae-M/Bootcamp-management-system/issues/1) and all 9 vertical-slice GitHub sub-issues ([#2–#10](https://github.com/Tnsae-M/Bootcamp-management-system/issues/1)) on integration branch `feat/spec-1-stabilization`:
      - [#2](https://github.com/Tnsae-M/Bootcamp-management-system/issues/2): One-click `APPLICANT` Admit/Reject (modal removed), transactional `STUDENT` Role Assignment with `GUEST` retention, and `authSlice` `activeRole` auto-promotion.
      - [#3](https://github.com/Tnsae-M/Bootcamp-management-system/issues/3): Division-scoped `GET/PUT /api/users`, password reset boundary, Division-scoped `GET /api/reports/analytics`, and live `AdminReports` KPIs.
      - [#4](https://github.com/Tnsae-M/Bootcamp-management-system/issues/4): Session proposal ISO timestamp & timing validation, Prisma error sanitization, `CalendarDays` icons, and `APPROVED`-only inline Attendance PINs with expired reopen UI.
      - [#5](https://github.com/Tnsae-M/Bootcamp-management-system/issues/5): `EXCUSED` `overrideNote` support, `GROUP_MILESTONE` `milestoneNumber` field, and Bootcamp-required Resources (file upload or external URL) with scoped `GET /api/resources`.
      - [#6](https://github.com/Tnsae-M/Bootcamp-management-system/issues/6): Livery UI shell (`Navbar` 72px height, Bell & `/dashboard/profile` wiring, `<Breadcrumbs />` removed, `Sidebar` neutral active pill, `Card` elevation polish, and 5–8 word `PageHeader` subtitles strictly on the 4 main role Dashboards).
      - [#7](https://github.com/Tnsae-M/Bootcamp-management-system/issues/7): `superAdminNav` vs. `divisionAdminNav` split, `SUPER_ADMIN` route guards, scoped managed Bootcamps & `GET /api/enrollments/division/:divisionId`, and live Division Admin Dashboard.
      - [#8](https://github.com/Tnsae-M/Bootcamp-management-system/issues/8): Clickable Student Bootcamp tiles → `StudentBootcampDetail`, Group member `telegramUsername`/`email` reveal, `StudentProgress` cleanup, and hiding `COMPLETED`/`ARCHIVED` Bootcamps across Student & Guest portals.
      - [#9](https://github.com/Tnsae-M/Bootcamp-management-system/issues/9): `rejectionNote` persistence, `AdminSessions` cross-cohort approval queue, and tabbed `AdminBootcampDetail` interior.
      - [#10](https://github.com/Tnsae-M/Bootcamp-management-system/issues/10): `DIVISION_MEMBER` Prisma enum + offline SQL migration `20261205172230_add_division_member_role`, real Weighted Score + `AuditLog` + leaderboard `enrollmentId`/status retention, and `AdminInduction` + Bootcamp Detail Induction tab.
      - **Code Review Fix Pass:** Fixed `resource.controller.js` `next(error)` forwarding & `X-Active-Role` upload access, added `requiredRole` guards on `/dashboard/{instructor,student,guest}`, added Session overlap conflict warnings in `AdminSessions`/`AdminSessionList`, extracted shared `ApplicantActionCell` & `EnrollmentScreeningList`, removed nested bordered weight boxes on `GuestDashboard`/`StudentBootcampDetail`, and enforced `GLOSSARY.md` wording.
17. **Documentation Alignment, Division Renaming & Responsive Design Research (2026-12-06):**
    - Aligned `README.md` with Spec #1, ADRs 0004–0018, and `GLOSSARY.md` (`4e2183e`), and removed obsolete backend loop audit docs (`00e750c`).
    - Updated division naming across `seed.js`, `LandingPage.tsx`, `AdminDivisions.tsx`, `POSTMAN_TEST_CASES.md`, `demo.credentials.md`, and docs (`Software Engineering` → `Development`, `Applied AI` → `Data Science`, `Cybersecurity & Defense` → `Cybersecurity`; see [`docs/division-names-research.md`](docs/division-names-research.md), `7d7f6e9`).
    - Completed static primary-source responsive design audit of `frontend/` across laptop (`1024px–1440px`), mobile (`<640px`/`<768px`), and tablet (`640px–1023px`) viewports in [`docs/responsive-design-research.md`](docs/responsive-design-research.md).
18. **Clean E2E DB Setup & Super Admin Scoped Role Assignment Fix (`881f854`, 2026-12-06):**
    - Applied Prisma migrations without `seed.js` to a clean PostgreSQL database (`csec_bms_clean`) and inserted the `SUPER_ADMIN` user (`tinsae.melkamu.tk@gmail.com`) for unseeded E2E testing.
    - Fixed `AdminUsers.tsx` & `utils/scope.ts` (`getRequiredScopeType`, `mergePendingRoleAssignment`) so selecting a role/target in the *Assign Scoped Roles* builder and clicking **Save Roles** automatically merges the pending assignment instead of silently submitting unchanged roles, updates `users` state immediately, and refreshes `fetchCurrentUser()` on self-edits.
    - Updated `authSlice.ts` (`resolveActiveRole`) so a stored `GUEST` `activeRole` auto-promotes to `DIVISION_ADMIN`, `INSTRUCTOR`, `SUPER_ADMIN`, or `STUDENT` on login or session refresh.
    - Added unit tests in `scope.test.ts` and `authSlice.test.ts` (`vitest run`: 58/58 passing; `tsc --noEmit`: 0 errors).
19. **P0 E2E Bug Fixes (`6b34b0c`–`12b7441`, 2026-12-07):**
    - **Registration Role & Redirect Loop (`6b34b0c`):** Returned `roles` from `registerGuest` in `auth.service.js` and derived fallback `roles` from `roleAssignments` in `authSlice.ts` so newly registered `GUEST` users land cleanly on `/dashboard/guest`.
    - **Attendance PIN & Check-in Time Window (`b8534d7`):** Enforced `startTime <= now <= endTime` in `attendance.service.js` (`openWindow`, `submitCode`) and gated PIN controls in `sessionForm.ts`, `InstructorSessions.tsx`, `InstructorDashboard.tsx`, and `StudentSessionSchedule.tsx` strictly to live `APPROVED` sessions.
    - **Instructor Groups Student Roster & Edit (`b4f11ff`):** Permitted bootcamp-scoped `INSTRUCTOR` access to `GET /api/enrollments/bootcamp/:id`, added `PUT /api/groups/:id`, fixed `assignLeaderAction` (`currentMembers`), prevented staff group creation from adding the instructor as leader, and added student assignment + group edit UI in `InstructorGroups.tsx`.
    - **Audit Logging & UI Alignment (`12b7441`):** Wired `logActivity` across `auth`, `users`, `divisions`, `bootcamps`, and `sessions` controllers, and updated `AdminAuditLog.tsx` / `AdminDashboard.tsx` to read `actor` and `metadata` (`205/205` backend tests across 25 files, `61/61` frontend tests across 6 files, `tsc --noEmit` 0 errors, `vite build` passing).

---

## 7. What the Next Session Can Focus On

1. **E2E Interactive Verification & Branch Merge (Priority #1 — Remaining):**
   - *Completed:* Backend hardening & tests committed (`655245b`), and offline `DIVISION_MEMBER` migration (`npx prisma migrate deploy`) applied.
   - *Remaining:* Verify flows live across roles on `feat/spec-1-stabilization` (Guest apply $\rightarrow$ Admin one-click Admit $\rightarrow$ Student Bootcamp detail & PIN attendance $\rightarrow$ Instructor Session/PIN/Resource/Milestone $\rightarrow$ Division Admin Session approval & Induction override) and merge `feat/spec-1-stabilization` into `main` when ready.
2. **Frontend Responsive Design Remediation ([`docs/responsive-design-research.md`](docs/responsive-design-research.md)) — Focus on Laptop & Mobile, plus Tablet:**
   - **P0 — Critical Breakages (Mobile, Tablet & `1024px` Laptop):**
     - Replace `overflow-hidden` with `overflow-x-auto` (or migrate to `DataTable`) on the 4 clipped tables (`AdminUsers.tsx#L293`, `AdminAuditLog.tsx#L85`, `InstructorAttendance.tsx#L208`, `AdminSessionList.tsx#L378`), and add `<640px` stacked card fallbacks for `AdminUsers`, `InstructorAttendance`, and `AdminInductionPanel`.
     - Fix `1024px–1279px` laptop 4-column compression (`StatGrid.tsx#L26`, `StudentProgress.tsx#L201`: use `sm:grid-cols-2 xl:grid-cols-4` or auto-collapse sidebar below `xl:`) where `w-64` sidebar + `md:px-6` leaves only `720px` content width at `1024px`.
     - Constrain inline `<select>` filter controls across 11+ pages (`w-full sm:w-auto max-w-full min-w-0`) and add `min-w-0` to `<main>` in `DashboardLayout.tsx#L53`.
   - **P1 — High-Impact Mobile & Short-Laptop Usability:**
     - Add `flex-wrap` / `flex-col sm:flex-row` + `min-w-0` to non-wrapping rows (`LandingPage.tsx#L99-L118,L170`, `AdminBootcamps.tsx#L342,L754`, `AdminDashboard.tsx#L287`, `InstructorDashboard.tsx`, `StudentDashboard.tsx`, `InstructorSessions.tsx#L249,L283`), and fix `StudentProgress.tsx#L162` (`text-left sm:text-right`).
     - Refactor `Modal.tsx#L68-L111` to `flex flex-col max-h-[90dvh] overflow-hidden` with `shrink-0` header/footer and `flex-1 overflow-y-auto` body for short `720px–768px` laptop viewports.
     - Group signal columns in `AdminInductionPanel.tsx#L174-L299` below `xl:` (`1280px`) to remove horizontal table scroll on standard laptops.
     - Upgrade mobile/tablet touch targets (`min-h-[44px] sm:min-h-0` on action buttons/navbar triggers) and prevent iOS Safari focus zoom (`text-base sm:text-sm` on `Input`/`Textarea`/`select`).
   - **P2 — Tablet & Mobile Progressive Polish:**
     - Evaluate `md:` (`768px–1023px`) `60px` icon-rail sidebar (`Sidebar.tsx#L138`), fix `StudentGroups.tsx#L233` (`sm:grid-cols-2 lg:grid-cols-3`), cap mobile drawer at `max-w-[85vw]` with Escape/focus trap, migrate `min-h-screen` to `min-h-dvh`, and tune mobile `Toaster` placement (`main.tsx#L17`).
3. **Open [`docs/issues.md`](docs/issues.md) Functional Fixes (P1–P3 Remaining):**
   - Hide sessions belonging to `COMPLETED` or `ARCHIVED` bootcamps across Instructor/Admin views.
   - Cascade-remove bootcamp-scoped roles (especially `INSTRUCTOR`) when a bootcamp transitions to `COMPLETED`.
   - Allow Division Admins to create sessions (as a backup when instructors are unavailable) in addition to approving them.
   - Filter students to only see their assigned group (`GET /api/groups/bootcamp/:bootcampId` + `StudentGroups.tsx`).
   - Replace hardcoded `StudentProgress` / `progress.service.js` weights & Group Milestones card with dynamic 4-signal scoring.
   - Induction list UX: hide/tab out decided students after accept/reject returns `200`.
   - Rename `"Bootcamp lifecycle"` header to `"Bootcamps"` and wrap long text in `AdminBootcamps`, `GuestApplications`, and `InstructorSessions`.
   - Divisions UI redesign (pending user design inspirations).

> [!IMPORTANT]
> **Standing `docs/issues.md` Maintenance Rule:** Whenever issues from [`docs/issues.md`](docs/issues.md) are fixed and committed, **automatically remove the resolved items from `docs/issues.md`** and update the open-issues list in [`HANDOFF.md`](HANDOFF.md) / [`docs/handoff.md`](docs/handoff.md) without waiting for the user to ask.
4. **Backend TypeScript Migration (ADR-0014):**
   - Migrate backend `src/**/*.js` → `.ts` and `tests/**/*.js` → `.ts`.
5. **Deployment Preparation:**
   - Dockerfile creation/review, production environment variable validation, and CI/CD check scripts.

---

## 8. Suggested Skills

When resuming work on this repository, the next agent should invoke:

- `codebase-design` — To preserve the deep module boundaries established in Tier 1 and Tier 2 primitives.
- `domain-modeling` — To keep `GLOSSARY.md` terms (`Group`, `Group Leader`, `Bootcamp`, `Division Member`, `Session`) and `ADR-0018` consistent.
- `diagnosing-bugs` — If any live runtime API, Prisma migration, or PostgreSQL issue appears during end-to-end verification.
- `tdd` — When introducing new API endpoints or complex feature slices.
