# CSEC-ASTU BMS — `docs/issues.md` Feasibility & Codebase Research Report

**Generated:** 2026-12-04  
**Scope:** Every issue in [`docs/issues.md`](file:///c:/web_dev_files/Bootcamp-management-system/docs/issues.md) verified against primary source files across `frontend/src/`, `backend/src/`, `backend/prisma/schema.prisma`, `GLOSSARY.md`, `docs/adr/0004–0017`, `docs/ui-ux-improvement-plan.md`, `docs/livery-udemy-com-v1/`, and `docs/images/ui ux inspiration dashboard.png`.

---

## Executive Summary

Manual testing surfaced **26 distinct functional, RBAC, API-contract, and UI/UX issues** across all four sections of [`docs/issues.md`](file:///c:/web_dev_files/Bootcamp-management-system/docs/issues.md). Inspecting the live codebase confirms that **most "mysterious failures" are concrete contract mismatches, missing `scopeGuard` / `resolveVisibleBootcampIds` enforcement, or incomplete ADR-0016/0017 migrations** rather than missing infrastructure.

### Critical Findings at a Glance

| Severity | Issue | Verified Root Cause |
|---|---|---|
| **P0 — Broken Core Flow** | **Guest → Student admission always fails (`POST /api/bootcamps/:id/screen`) & never grants `STUDENT` role** | `AdminEnrollments.tsx` sends `{ enrollmentId, status, note }`; `bootcamp.controller.js` reads `{ enrollmentId, decision, reason }` (so `decision` is `undefined`, throwing HTTP 400). Even if fixed, `bootcamp.service.js:screenApplicantAction` only updates `Enrollment.status` and never creates a `UserRoleAssignment` (`BOOTCAMP` scope). |
| **P0 — RBAC Leak** | **Division Admin sees/filters all Divisions' Bootcamps and all CSEC-ASTU Users** | `GET /api/bootcamps` (`bootcamp.route.js`) is completely unauthenticated/unscoped; `GET /api/users` (`user.routes.js`) only runs `authGuard` and returns every `User` in the database; `navigation.ts` maps `SUPER_ADMIN` and `DIVISION_ADMIN` to the exact same `adminNav` array; `App.tsx` omits `requiredRole` on `<ProtectedRoute>`. |
| **P0 — Broken Instructor Flow** | **Session proposal fails with raw Prisma error / non-user-friendly toast** | `InstructorSessions.tsx` sends `startTime: "14:00"` (time-only string) and `date: "YYYY-MM-DD"`; `session.service.js` runs `new Date("14:00")` → `Invalid Date` (`NaN`), bypassing `validateSessionTiming()` and crashing inside `prisma.session.create()`, which `error.middleware.js` forwards verbatim to the toast. |
| **P0 — Broken Instructor Flow** | **`EXCUSED` attendance note rejected even when filled in** | `InstructorAttendance.tsx` / `attendance.service.ts` sends `{ overrideNote }`; `attendance.controller.js` destructures `{ note }` (ignoring `overrideNote`), so `overrideAttendanceRecord()` sees `note = ""` and throws 400. |
| **P0 — Broken Instructor Flow** | **Publishing a Resource always fails** | `InstructorResources.tsx` has no `sessionId` selector (calls `uploadResource(formData)` without `sessionId`, triggering a synchronous JS throw in `services/index.ts`), and sends an external `url` without a file while `resource.controller.js` rejects any request lacking `req.file`. |
| **P0 — Missing Admin Workflows** | **No Division Admin UI for Session Approval/Rejection, Bootcamp interior, or Induction Review & Override** | Backend endpoints exist (`PUT /api/sessions/:id/approve`, `PUT /api/sessions/:id/reject`, `GET /api/induction/leaderboard/:bootcampId`, `POST /api/induction/decide`, and `inductionService` exists in `services/index.ts`), but zero Admin routes/pages consume them. |
| **P1 — Broken Instructor Flow** | **`GROUP_MILESTONE` Task creation fails on missing `milestoneNumber`** | `task.service.js:validateTaskDefinition` requires positive integer `milestoneNumber` for `GROUP_MILESTONE`; `InstructorTasks.tsx` has no input for it. |
| **P1 — Data Integrity** | **Induction `INDUCTED` decision assigns `role: "STUDENT"` instead of `DIVISION_MEMBER`** | `induction.service.js:recordDecisionAction` upserts `role: "STUDENT"` with `DIVISION` scope because `Role` enum in `schema.prisma` lacks `DIVISION_MEMBER` (despite `GLOSSARY.md` and `recordInductionDecision()` specifying `DIVISION_MEMBER`). |

---

## ADR Conflicts & Domain Governance Notes

Per [`docs/agents/domain.md`](file:///c:/web_dev_files/Bootcamp-management-system/docs/agents/domain.md), the following potential conflicts with `GLOSSARY.md` and accepted ADRs were identified:

1. **Removing `Breadcrumbs` (`Navbar.tsx`) vs. Nested Student Bootcamp Route (`StudentBootcamps` → Bootcamp Detail):**
   - `docs/issues.md` asks to remove breadcrumbs because there is no back button. Removing global breadcrumbs in `Navbar.tsx` does **not** conflict with any ADR, provided sub-pages introduced for nested navigation (e.g., `/dashboard/student/bootcamps/:bootcampId`) include an explicit in-page back link (matching the pattern already used in `StudentSessions.tsx#L205-L211`).
2. **Direct Admit/Reject without Confirmation/Note Modal vs. Accountability (`GLOSSARY.md` / `ADR-0008` pattern):**
   - No ADR mandates a modal for *applicant screening* (`ADR-0008` applies to end-of-bootcamp *Induction* decisions and audit logs). Removing the screening modal is ADR-compliant, though `screenApplicantAction` should still write an `AuditLog` entry or optional reason if desired later.
3. **Splitting Admin Navigation vs. `ADR-0011` (Frontend Route Partitioning by Role):**
   - `ADR-0011` lists `/dashboard/admin/*` as the portal prefix for admin personas, while `ADR-0005` strictly scopes `DIVISION_ADMIN` to their `Division` and makes `SUPER_ADMIN` the sole global role. Currently `navigation.ts` merges both under `adminNav` and `App.tsx` applies no route-level role check. Partitioning nav items and adding route-level guards (`SUPER_ADMIN`-only for `/divisions` and `/audit-log`) resolves the `ADR-0005` violation while staying fully inside `ADR-0011`'s `/dashboard/admin/*` portal structure.
4. **Student Bootcamp Detail Route (`/dashboard/student/bootcamps/:bootcampId`) vs. `ADR-0011`:**
   - > _Extends `ADR-0011` (Frontend Route Partitioning by Role), does not contradict it:_ Adding a parameterized child route `/dashboard/student/bootcamps/:bootcampId` stays inside the `/dashboard/student/*` role branch while eliminating cross-cohort filter clutter.
5. **`DIVISION_MEMBER` Role Missing from Prisma `Role` Enum (`schema.prisma` vs. `GLOSSARY.md`):**
   - `GLOSSARY.md` defines `Division Member` ("A Student who has been formally inducted into a Division... The highest earned status in the club") and `induction.service.js#L75` constructs `role: "DIVISION_MEMBER"`, **but** `schema.prisma#L15-L21` `enum Role` only defines `SUPER_ADMIN | DIVISION_ADMIN | INSTRUCTOR | STUDENT | GUEST`, so `induction.service.js#L235` falls back to upserting `role: "STUDENT"` with `scopeType: "DIVISION"`. Adding `DIVISION_MEMBER` (or clarifying in `/domain-modeling` whether inducted students receive `DIVISION_MEMBER`) should be flagged before building the Induction Review UI.
6. **`AdminReports.tsx` Hardcoded Metrics vs. Real Analytics (`report.service.js`):**
   - `AdminReports.tsx#L105-L134` displays hardcoded `89.4%`, `92.1%`, `84.0%` KPIs while ignoring the `analytics` state fetched from `GET /api/reports/analytics` (`report.service.js#L42-L75`), and `report.service.js#L4` stores reports in an in-memory array (`memoryReports = []`) that wipes on server restart.

---

## Section 1 — All Roles (`docs/issues.md` lines 9–20)

### Issue 1.1 — Minimal, Modern Dashboard Redesign (Livery/Udemy + Inspiration PNG)
- **Issue:** Redesign dashboards to be minimal, modern, and user-friendly using `docs/livery-udemy-com-v1` (sidebars, navbars, buttons, layout—without Udemy's violet accent) and [`docs/images/ui ux inspiration dashboard.png`](file:///c:/web_dev_files/Bootcamp-management-system/docs/images/ui%20ux%20inspiration%20dashboard.png).
- **Current State & Root Cause:**
  - [`docs/ui-ux-improvement-plan.md`](file:///c:/web_dev_files/Bootcamp-management-system/docs/ui-ux-improvement-plan.md) already mapped Livery tokens into [`frontend/src/index.css`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/index.css#L4-L145) (neutral `#090d16` / `#121826` dark surfaces, untinted shadows `--shadow-soft` / `--shadow-card`, `Geist Variable`, CSEC Electric Blue `#2563eb` / `#3b82f6`).
  - However, Tier 1/2 components and pages have not been updated to match the visual calmness of the inspiration PNG:
    - [`Sidebar.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/layout/Sidebar.tsx#L36-L38) uses loud full-bleed `bg-[var(--primary)] text-[var(--primary-foreground)]` on the active nav item instead of the subtle neutral pill (`bg-[var(--surface-alt)]` / muted highlight with crisp text) seen in the inspiration PNG.
    - [`Navbar.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/layout/Navbar.tsx#L77-L111) is `h-16` (64px) rather than Livery's `72px` (`h-[72px]`), has an unwired Bell `<Button>` (`#L109-L111` has no `onClick` handler or unread badge!), and its Profile menu item (`#L180`) navigates to `/profile`, which does **not** exist in [`App.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/App.tsx#L96-L188) (hits `NotFoundPage`).
    - [`StatGrid.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/common/StatGrid.tsx#L33-L70) renders KPIs well structurally, matching the inspiration PNG's top 3-card row (label top-left, value bottom-left, icon badge top-right), though page-level dashboards overload lower grids with verbose 1px borders and crowded action footers.
- **Recommended Approach:**
  - Execute Phases 2–4 of [`docs/ui-ux-improvement-plan.md`](file:///c:/web_dev_files/Bootcamp-management-system/docs/ui-ux-improvement-plan.md) per `ADR-0013` (edit Tier 1 & Tier 2 primitives once so all 30+ screens inherit changes):
    1. Update [`Sidebar.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/layout/Sidebar.tsx#L36) active nav item to a neutral pill (`bg-[var(--surface-alt)] text-[var(--foreground)] font-semibold`) like the inspiration PNG, reserving `--primary` for primary CTAs.
    2. Wire [`Navbar.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/layout/Navbar.tsx) Notification Bell to the role's `/notifications` route (and fix `/profile` navigation to `/dashboard/guest/profile` or a shared `/dashboard/profile` route). Adjust navbar height to `h-[72px]` (`DashboardLayout.tsx` `pt-[88px]`/`pt-24` clearance) per `layout.md` and `ADR-0013`.
    3. Use borderless/hairline soft-shadow cards (`--shadow-soft`), concise metadata pills, and clean list rows matching the inspiration PNG (`Recent enrolled course` / `Upcoming Class` rows).
- **Testing Seam:** [`frontend/src/tests/navigation.test.ts`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/tests/navigation.test.ts) + React Testing Library render tests for `Sidebar` / `Navbar`.

---

### Issue 1.2 — Remove Breadcrumbs from Navbar
- **Issue:** "I don't see the need for the breadcrumbs. there is no back button to return user to a previous page."
- **Current State & Root Cause:**
  - [`Navbar.tsx#L96-L99`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/layout/Navbar.tsx#L96-L99) renders `<Breadcrumbs />` from [`Breadcrumbs.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/common/Breadcrumbs.tsx).
  - [`Breadcrumbs.tsx#L33-L42`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/common/Breadcrumbs.tsx#L33-L42) auto-generates segments like `Home > Dashboard > Admin > Bootcamps`, where `Home` links to `/` (LandingPage) and `Dashboard` links to `/dashboard` (which immediately redirects back to the portal root), while raw UUIDs in future nested routes (e.g. `/bootcamps/:id`) would render ugly UUID breadcrumbs.
- **Feasibility:** Directly feasible and low-risk.
- **Recommended Approach:**
  - Remove `<Breadcrumbs />` from [`Navbar.tsx#L96-L99`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/layout/Navbar.tsx#L96-L99) and replace the left flex slot with a clean greeting or empty spacer (matching the inspiration PNG's clean top bar), optionally keeping an explicit contextual Back button inside nested detail views (like `StudentSessions.tsx#L205` / `StudentBootcampDetail`). Check [`common/index.ts`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/common/index.ts) for unused exports before removing `Breadcrumbs.tsx`.
- **Testing Seam:** Frontend render test on `Navbar` verifying breadcrumb nav is absent and mobile menu trigger still works.

---

### Issue 1.3 — `PageHeader` Subtitles / Purpose Descriptions
- **Issue:** `"Global system administration, cohort lifecycle governance, and division oversight"` (and similar `PageHeader` subtitles) is small text where it should be the dashboard's purpose explanation; should be modified or removed entirely.
- **Current State & Root Cause:**
  - [`PageHeader.tsx#L38-L42`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/common/PageHeader.tsx#L38-L42) renders `description` in `text-sm text-[var(--muted-foreground)]`, and every page passes verbose, bureaucratic 10–15 word subtitles (e.g., `AdminDashboard.tsx#L96`, `AdminDivisions.tsx#L170`, `AdminBootcamps.tsx#L287`, `StudentDashboard.tsx#L91`, `InstructorDashboard.tsx#L101`).
  - Meanwhile, [`docs/ui-ux-improvement-plan.md#L218-L221`](file:///c:/web_dev_files/Bootcamp-management-system/docs/ui-ux-improvement-plan.md#L218-L221) and `docs/livery-udemy-com-v1/voice.md` specify sentence-case titles and direct ~5–8 word copy (like the inspiration PNG: `"Here overview of your course"`).
- **Recommended Approach:**
  - Keep `description?: string` optional in [`PageHeader.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/common/PageHeader.tsx), remove the verbose bureaucratic subtitles from inner CRUD/list pages (where the title is self-explanatory), and on main role dashboards (`AdminDashboard`, `InstructorDashboard`, `StudentDashboard`, `GuestDashboard`) replace them with concise, role-accurate 5–8 word plain-English summaries (e.g., `"Overview of your division's cohorts and applicants."` for Division Admin, `"Track your sessions, tasks, and progress."` for Student).
- **Testing Seam:** Component snapshot/DOM test on `PageHeader` confirming `description` is optional and renders cleanly when omitted.

---

### Issue 1.4 — Complete Card UI Redesign
- **Issue:** "the Card design UIs are very very bad. needs a complete card redesign."
- **Current State & Root Cause:**
  - Tier 1 [`card.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/ui/card.tsx#L4-L78) uses `rounded-2xl border border-[var(--border)]` with `p-5 pb-3` / `px-5 pb-5 pt-0`, and nearly every page overrides it with inconsistent inline `className="border-[var(--border)] shadow-xs"` and cramped `p-4` / `pt-2 border-t` footers (e.g. `AdminBootcamps.tsx#L318`, `StudentBootcamps.tsx#L78`, `GuestDashboard.tsx#L179`, `InstructorResources.tsx#L131`).
  - Look at the inspiration PNG: cards rely on clean surface contrast + soft diffused shadow (`--shadow-soft` / `--shadow-card`), subtle or absent outer borders in light mode (1px subtle `#232d42` in dark mode), generous internal breathing room (`20–24px`), clean icon badges (`bg-[var(--surface-alt)] rounded-lg`), minimal pill badges, and **zero nested bordered boxes inside cards** (unlike `StudentBootcamps.tsx#L114` and `GuestDashboard.tsx#L216`, which put bordered gray weight tables inside every card).
- **Recommended Approach:**
  - Redesign [`card.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/ui/card.tsx) per `ADR-0013` and `ui-ux-improvement-plan.md`:
    - Standardize default padding (`p-5 md:p-6`), radius (`rounded-2xl` / `16px` for major cards, `rounded-lg` / `8px` for inner list rows per Livery), subtle border (`border-[var(--border-subtle)]` in light mode, `border-[var(--border)]` in dark mode), and untinted `--shadow-soft` lifting to `--shadow-card` on hover.
    - Strip redundant `border-[var(--border)] shadow-xs` overrides from pages so Tier 1 `Card` controls the visual style globally.
    - Simplify card content across `GuestDashboard`, `StudentBootcamps`, `AdminDivisions`, `AdminBootcamps`, `InstructorResources`, `StudentResources`: move dense breakdown boxes (like Induction Signal weights) out of overview cards into detail views/modals.
- **Testing Seam:** Visual review + Vitest/RTL render test for `Card` variants.

---

### Issues 1.5, 1.6, 1.7 — Guest → Student Admission Flow, Button Visibility, Modal Removal, and Role Assignment (URGENT)
These three bullets in `docs/issues.md` (lines 18–20) describe one end-to-end broken mechanism:

1. **Issue 1.5 (Button visibility + screening errors):**
   - `AdminEnrollments.tsx#L198-L216` renders **both** `Admit` and `Reject` buttons on **every** `Enrollment` row regardless of `enr.status` (`STUDENT`, `APPLICANT_REJECTED`, `INDUCTED`, `DROPPED`, etc.).
   - Furthermore, clicking `Admit` or `Reject` ALWAYS fails with **HTTP 400** (`"Invalid screening decision: undefined. Must be ACCEPT or REJECT."`) because:
     - [`AdminEnrollments.tsx#L88-L92`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminEnrollments.tsx#L88-L92) and [`enrollments.service.ts#L28-L30`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/services/enrollments.service.ts#L28-L30) send `{ enrollmentId, status: 'STUDENT' | 'APPLICANT_REJECTED', note }`.
     - [`bootcamp.controller.js#L120-L127`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/bootcamps/bootcamp.controller.js#L120-L127) reads `{ enrollmentId, decision, reason }` (`decision` is `undefined`!).
     - [`bootcamp.service.js#L128-L152, L320-L347`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/bootcamps/bootcamp.service.js#L320-L347) expects `decision === "ACCEPT" | "REJECT"`, and rejects any non-`APPLIED` enrollment.
   - *(Note: the strange quoted string in `docs/issues.md` line 18 is a copy-paste artifact from line 27 in the user's notes; the actual API error returned is HTTP 400 from `screenApplicantAction`.)*
2. **Issue 1.6 (Remove modal; direct Admit / Reject actions):**
   - [`AdminEnrollments.tsx#L75-L80, L224-L264`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminEnrollments.tsx#L224-L264) routes both `Admit` and `Reject` to `openScreeningModal(enr, defaultStatus)`, requiring a second dropdown + submit click inside a modal.
   - **Recommended Approach:** Remove `screenModalOpen` and the screening `<Modal>` entirely. Clicking **Admit** or **Reject** (rendered **only** when `enr.status === 'APPLICANT'`) should directly dispatch the screening request with per-row loading state (`processingId`) and refresh the list.
3. **Issue 1.7 (Guest → Student role transition missing!):**
   - **Critical Backend Gap:** Look at [`bootcamp.service.js#L337-L346`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/bootcamps/bootcamp.service.js#L337-L346): `screenApplicantAction` updates `prisma.enrollment` to `status: "STUDENT"` and **never creates a `UserRoleAssignment`**!
   - Look at [`auth.service.js#L174-L175, L223-L224, L270-L271`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/auth/auth.service.js#L270-L271) and [`scopeVisibility.js#L54-L67`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/utils/scopeVisibility.js#L54-L67): a user's `roles` array and `roleAssignments` are derived exclusively from `UserRoleAssignment`. Without upserting `{ userId: enrollment.userId, role: "STUDENT", scopeType: "BOOTCAMP", scopeId: enrollment.bootcampId }` inside a `$transaction` (plus setting `user.department = bootcamp.divisionId` if empty, matching [`enrollment.service.js#L27-L33`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/enrollments/enrollment.service.js#L27-L33)), an admitted Guest still has `roles: ["GUEST"]`, cannot switch to `STUDENT` in `Navbar`, and fails `roleGuard` / `scopeGuard` checks!
- **Recommended Fix (Backend + Frontend):**
  - **Backend (`bootcamp.controller.js` + `bootcamp.service.js`):**
    1. In `bootcamp.controller.js:screenApplicant`: accept canonical `{ enrollmentId, decision, reason }` **and** normalize `{ status, note }` (`status === 'STUDENT' → 'ACCEPT'`, `status === 'APPLICANT_REJECTED' → 'REJECT'`) for backwards compatibility, or standardize `enrollments.service.ts` to send `{ enrollmentId, decision: 'ACCEPT' | 'REJECT' }`.
    2. In `bootcamp.service.js:screenApplicantAction`: wrap in `prisma.$transaction`:
       - Verify `enrollment.bootcampId` matches `:id` route param (`req.params.id`) so a Division Admin of Division A cannot pass a Division B `enrollmentId` in the body! *(Security fix: currently `scopeGuard` checks `req.params.id`, while `screenApplicantAction` looks up `enrollmentId` without checking `enrollment.bootcampId === req.params.id`!)*
       - Update `Enrollment.status` to `STUDENT` or `APPLICANT_REJECTED`.
       - When `ACCEPT`, upsert `UserRoleAssignment` (`{ userId: enrollment.userId, role: "STUDENT", scopeType: "BOOTCAMP", scopeId: enrollment.bootcampId }`) and create an in-app `Notification` for the accepted/rejected user.
  - **Frontend (`AdminEnrollments.tsx` + `enrollments.service.ts`):**
    1. Only render `Admit` and `Reject` buttons when `enr.status?.toUpperCase() === 'APPLICANT'` (show status badge / `"Screened"` text for all other statuses).
    2. Remove the screening modal; wire `Admit` / `Reject` buttons directly to `enrollmentsService.screenApplicant(bootcampId, { enrollmentId: enr.id, decision: 'ACCEPT' | 'REJECT' })` with optimistic/per-row spinner state.
- **Testing Seam:** Extend [`backend/tests/bootcamp.service.test.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/bootcamp.service.test.js) to test `screenApplicantAction` creates `UserRoleAssignment` (`BOOTCAMP` scope) on `ACCEPT`, rejects cross-bootcamp `enrollmentId` mismatch, and accepts only `APPLICANT` rows.

---

## Section 2 — Division Admin (`docs/issues.md` lines 22–33)

### Issue 2.1 — Division CRUD RBAC Check (`Division Admin` vs. `Super Admin`)
- **Issue:** "needs a RBAC check since this role has CRUD abilities on other divisions which shouldn't be."
- **Current State & Root Cause:**
  - **Backend ([`division.route.js#L12-L23`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/divisions/division.route.js#L12-L23)):** `POST /`, `PUT /:id`, and `DELETE /:id` already enforce `authGuard, roleGuard("SUPER_ADMIN")`. However, `GET /api/divisions` (`#L14`) and `GET /api/divisions/:id` (`#L15`) only enforce `authGuard` (no scoping).
  - **Frontend ([`AdminDivisions.tsx#L168-L258`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDivisions.tsx#L168-L258)):** Renders `Add Division`, `Edit`, `Details`, and `Archive` (`Trash2`) buttons unconditionally to anyone on `/dashboard/admin/divisions` (including `DIVISION_ADMIN`), because `App.tsx` does not gate the route and `AdminDivisions.tsx` never checks `activeRole === 'SUPER_ADMIN'`.
  - **Bonus RBAC Leak in Users ([`user.routes.js#L16-L22`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/users/user.routes.js#L16-L22), [`user.controller.js#L179-L217`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/users/user.controller.js#L179-L217)):** `PUT /api/users/:id` allows `DIVISION_ADMIN` to assign `INSTRUCTOR`/`STUDENT` roles to **any** bootcamp across **any** division (no `scopeGuard` checking that target `scopeId` bootcamps belong to the Division Admin's division!), and `GET /api/users` returns all users globally.
- **Recommended Approach:**
  - Keep `POST`/`PUT`/`DELETE /api/divisions` strictly `SUPER_ADMIN` on backend.
  - Hide `/dashboard/admin/divisions` from `DIVISION_ADMIN` sidebar (`navigation.ts`) and guard the route in `App.tsx` with `<ProtectedRoute requiredRole="SUPER_ADMIN">` (see Issue 2.5).
  - Also lock down `PUT /api/users/:id` and `PUT /api/auth/admin/reset-password/:userId` so `DIVISION_ADMIN` can only modify users/assignments scoped to their own `Division`!

---

### Issue 2.2 — Division Admin Sees Other Divisions' Bootcamps (Bootcamps Page & Enrollments Filter)
- **Issue:** "It should only see bootcamps of it's own division but it is currently seeing other divisions bootcamps which is another RBAC issue. both inside the bootcamps page and also the filter bar in the enrollments page"
- **Current State & Root Cause:**
  - [`bootcamp.route.js#L19`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/bootcamps/bootcamp.route.js#L19) defines `router.get("/", getBootcamps)` with **no auth middleware and no scope filtering** (intentionally public for LandingPage & Guest catalogue).
  - [`AdminBootcamps.tsx#L84-L85`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminBootcamps.tsx#L84-L85) and [`AdminEnrollments.tsx#L49`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminEnrollments.tsx#L49) both call `bootcampsService.getBootcamps()` (`GET /api/bootcamps`) with no `divisionId` filter and no client/server scope filtering!
  - Furthermore, `AdminBootcamps.tsx#L418-L430` lets a `DIVISION_ADMIN` pick *any* division in the Create Bootcamp modal dropdown.
- **Recommended Approach (Simpler & Secure Dual Fix):**
  1. **Backend:** Keep `GET /api/bootcamps` public for `Guest` / `LandingPage`, OR add an optional auth + scope mode: e.g., when `?scoped=true` (or on a dedicated authenticated query parameter / `GET /api/bootcamps/manage` or `optionalAuth` checking `X-Active-Role === 'DIVISION_ADMIN'`), filter `where: { divisionId: { in: adminDivisionIds } }` using the same `resolveVisibleBootcampIds` pattern from [`scopeVisibility.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/utils/scopeVisibility.js). **Simpler still:** pass `?mine=true` or use an authenticated `optionalAuth` check when `X-Active-Role: DIVISION_ADMIN` is sent on `GET /api/bootcamps` (or call `divisionsService` / `getBootcampsByDivision(divisionId)` on Admin pages). Using a backend `scope=managed` query param (guarded by `authGuard`) guarantees `DIVISION_ADMIN` cannot bypass it via DevTools, while leaving public `GET /api/bootcamps` intact for Guests.
  2. **Frontend:** On `AdminBootcamps.tsx`, `AdminEnrollments.tsx`, and `AdminUsers.tsx`, fetch managed bootcamps scoped to the active `DIVISION_ADMIN`'s `roleAssignments` (`scopeType === 'DIVISION'`), and in `AdminBootcamps.tsx` Create Modal lock/auto-select the Division Admin's single division (hide the Division selector if they only administer one division).
- **Testing Seam:** Add unit tests in `backend/tests/scope.visibility.test.js` and `frontend/src/tests/scope.test.ts` covering `DIVISION_ADMIN` bootcamp filtering.

---

### Issue 2.3 — Audit Log Failed Request & Sidebar Visibility for Division Admin
- **Issue:** "sends a failed audit log request when they really shouldn't send it as long as they are not super admins with access to audit logs. the audit log shouldn't be visible on the sidebar too."
- **Current State & Root Cause:**
  - [`activity.routes.js#L7`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/audit/activity.routes.js#L7) guards `GET /api/audit` with `roleGuard(["ADMIN"])`. In [`role.guard.js#L6-L9`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/middleware/role.guard.js#L6-L9), `SUPER_ADMIN` implies `ADMIN`, whereas `DIVISION_ADMIN` does **not** — so `GET /api/audit` returns **403 Forbidden** for `DIVISION_ADMIN`.
  - [`AdminDashboard.tsx#L48`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDashboard.tsx#L48) unconditionally calls `auditService.getActivities(5)` on mount for every role hitting `/dashboard/admin`, firing a failing 403 XHR request (silently swallowed by `.catch(() => [])`, leaving an empty audit card).
  - [`navigation.ts#L64, L158-L159`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/config/navigation.ts#L64) shares `adminNav` between `SUPER_ADMIN` and `DIVISION_ADMIN`, exposing `"Audit Log"` in the sidebar to `DIVISION_ADMIN`.
- **Recommended Approach:**
  - Split `superAdminNav` and `divisionAdminNav` in [`navigation.ts`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/config/navigation.ts) (remove `Divisions` and `Audit Log` from `divisionAdminNav`).
  - Gate `auditService.getActivities(5)` in `AdminDashboard.tsx` (or split `AdminDashboard` into `SuperAdminView` vs `DivisionAdminView` — see Issue 2.4) so `DIVISION_ADMIN` never triggers `GET /api/audit`.
  - Add `<ProtectedRoute requiredRole="SUPER_ADMIN">` around `/dashboard/admin/audit-log` in [`App.tsx#L130`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/App.tsx#L130).
- **Testing Seam:** Update [`frontend/src/tests/navigation.test.ts`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/tests/navigation.test.ts#L17-L22) so `getNavForRole('DIVISION_ADMIN')` asserts `not.toContain('Audit Log')` and `not.toContain('Divisions')`.

---

### Issue 2.4 — Division Admin Dashboard: Replace Divisions Card with Division Applicants Table/Card
- **Issue:** "the csec astu divisions card section in the dashboard is not necessary for a single division leader. instead of a divisions list big card in the division admin dashboard, have a card or table that contains any user that applied to a bootcamp inside the division."
- **Current State & Root Cause:**
  - [`AdminDashboard.tsx#L116-L182`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDashboard.tsx#L116-L182) renders the global `"CSEC-ASTU Divisions"` card + `"Recent System Activity"` card identically for both `SUPER_ADMIN` and `DIVISION_ADMIN`.
  - Backend currently has `GET /api/enrollments/bootcamp/:id` ([`enrollment.routes.js#L20-L35`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/enrollments/enrollment.routes.js#L20-L35)), which requires querying per bootcamp rather than across a division.
- **Recommended Approach (Simpler & Cleaner):**
  - **Backend:** Add a lightweight endpoint `GET /api/enrollments/division/:divisionId` (or `GET /api/enrollments?status=APPLICANT` scoped via `resolveVisibleBootcampIds` / `scopeGuard` for `DIVISION_ADMIN`), returning pending `APPLICANT` (or all) enrollments across all bootcamps in the admin's division in **one** query instead of N+1 requests per bootcamp.
  - **Frontend:** Branch `AdminDashboard.tsx` cleanly by `activeRole === 'SUPER_ADMIN'` vs `'DIVISION_ADMIN'` (two focused sub-components inside `AdminDashboard.tsx` or `SuperAdminDashboard` / `DivisionAdminDashboard` views):
    - For `DIVISION_ADMIN`: replace both the `"CSEC-ASTU Divisions"` card and the 403 `"Recent System Activity"` card with:
      1. A **Division Applicants** card/table listing recent `APPLICANT` users for bootcamps in their division (with direct `Admit` / `Reject` actions or `"Review All"` link to `/dashboard/admin/enrollments`).
      2. A **Pending Session Approvals** summary card (tying directly into Issue 2.7!).
- **Testing Seam:** Backend service test for division-scoped enrollment query + frontend dashboard role rendering test.

---

### Issue 2.5 — Repetitive RBAC in Division Pages: Hide `Divisions` Sidebar Item & `New Division` Button
- **Issue:** "RBAC issues are very repetitive in division pages. now, the sidebar shouldn't contain 'divisions', the 'new division' button shouldn't be visible if the role of user is any role except super admin."
- **Current State & Root Cause:**
  - [`navigation.ts#L54, L158-L159`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/config/navigation.ts#L54) includes `{ label: 'Divisions', to: '/dashboard/admin/divisions' }` in `adminNav` for `DIVISION_ADMIN`.
  - [`AdminDashboard.tsx#L103-L106`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDashboard.tsx#L103-L106) renders `<Button ...>New Division</Button>` unconditionally.
  - [`AdminDivisions.tsx#L172-L175`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDivisions.tsx#L172-L175) renders `Add Division` unconditionally.
  - [`App.tsx#L125`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/App.tsx#L125) allows `DIVISION_ADMIN` to navigate directly to `/dashboard/admin/divisions`.
- **Recommended Approach:**
  - Create distinct `superAdminNav` vs `divisionAdminNav` in [`navigation.ts`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/config/navigation.ts) (removing `Divisions` and `Audit Log` from `divisionAdminNav`, and adding `Sessions` and `Induction` to `divisionAdminNav` — see Issues 2.7 & 2.9).
  - Gate `New Division` button in `AdminDashboard.tsx` (and `Add/Edit/Delete` in `AdminDivisions.tsx`) with `activeRole === 'SUPER_ADMIN'`.
  - Update `<ProtectedRoute>` in [`ProtectedRoute.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/components/layout/ProtectedRoute.tsx) and [`App.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/App.tsx#L125-L130) to support `requiredRole="SUPER_ADMIN"` on `/dashboard/admin/divisions` and `/dashboard/admin/audit-log`.
- **Testing Seam:** [`frontend/src/tests/navigation.test.ts`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/tests/navigation.test.ts) — update line 20 (`expect(allLabels).not.toContain('Divisions')` for `DIVISION_ADMIN`).

---

### Issue 2.6 — Division Admin KPI `"Total Users"` Should Show Division Users, Not All Club Users
- **Issue:** "also in the 4 main cards, total users should be in this case for the divisions total number of users, not the whole clubs(csec-astu)."
- **Current State & Root Cause:**
  - [`AdminDashboard.tsx#L47, L66-L71`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDashboard.tsx#L47) calls `usersService.getUsers()` (`GET /api/users`) and displays `users.length`.
  - [`user.controller.js#L140-L159`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/users/user.controller.js#L140-L159) and [`user.service.js#L104-L120`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/users/user.service.js#L104-L120) return **all** users in PostgreSQL without any `Division` or `Bootcamp` scoping!
  - Furthermore, the other 3 KPI cards in `AdminDashboard.tsx#L72-L89` also reflect global club state (`Active Divisions: divisions.length`, `Total Cohorts: bootcamps.length`, `System Health: Operational`).
- **Recommended Approach:**
  - **Backend (`user.service.js` + `user.controller.js`):** When `req.headers['x-active-role'] === 'DIVISION_ADMIN'` (and not `SUPER_ADMIN` active), scope `getAllUsers` to users who either:
    - hold a `UserRoleAssignment` on that `divisionId` or any `bootcampId` inside that division, OR
    - have an `Enrollment` in any bootcamp inside that division, OR
    - have `department === divisionId`.
    - Also guard `GET /api/users` with `roleGuard(["SUPER_ADMIN", "DIVISION_ADMIN", "ADMIN"])` instead of bare `authGuard` (`user.routes.js#L16`) so ordinary students/guests cannot dump the entire club user directory!
  - **Frontend (`AdminDashboard.tsx`):** For `DIVISION_ADMIN`, replace the 4 KPI cards with division-relevant metrics:
    1. **Division Users** (scoped count from `GET /api/users`)
    2. **Division Bootcamps** (scoped count, active/open breakdown)
    3. **Pending Applicants** (count of `APPLICANT` enrollments in division)
    4. **Pending Sessions** (count of `PENDING` sessions awaiting approval in division)
- **Testing Seam:** New unit tests in `backend/tests/user.roles.test.js` verifying `getAllUsers` scopes by `DIVISION_ADMIN` division and blocks unprivileged callers.

---

### Issues 2.7 & 2.8 — Division Admin Session Approval UI & Access Inside Division Bootcamps
- **Issue 2.7:** "There is no UI that guides the division admin to approve or reject a session request sent by an instructor. possible fix: create or use existing sessions page where the list of sessions to approve or reject are listed along with the relevant data(instructor name, session name,...) along with the approve and reject button with the real functionality, not routing to the same modal as student approval."
- **Issue 2.8:** "there is no way for division admin to access the inside of his divisions bootcamps(attendance, sessions,...). possible fix: clone the sessions page instructor or students are using and modify it accordingly so that the division admin can perform his activities like session approval."
- **Current State & Root Cause:**
  - **Backend already exists and is ready!**
    - `GET /api/sessions` (`session.controller.js#L49-L66`, `session.service.js#L150-L168`) ALREADY uses `resolveVisibleBootcampIds()` in `scopeVisibility.js#L69-L87`, which automatically returns all sessions belonging to the `DIVISION_ADMIN`'s division bootcamps (including `bootcamp`, `instructor`, and `attendanceCode`!).
    - `PUT /api/sessions/:id/approve` and `PUT /api/sessions/:id/reject` (`session.routes.js#L27-L60`) are ALREADY protected by `scopeGuard({ requiredRole: "DIVISION_ADMIN", scopeType: "DIVISION", ... })`.
    - `GET /api/attendance/session/:sessionId` (`attendance.route.js#L58`) and `GET /api/tasks?bootcampId=...` (`task.routes.js`) already work for `DIVISION_ADMIN`.
    - Frontend [`sessionsService`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/services/sessions.service.ts#L28-L35) ALREADY has `approveSession(id)` and `rejectSession(id, rejectionNote?)`!
  - **Minor Backend Bug Found:** Look at [`session.controller.js#L37`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/sessions/session.controller.js#L37) vs [`sessions.service.ts#L33`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/services/sessions.service.ts#L33):
    - Frontend `rejectSession` sends `{ rejectionNote }` in the request body.
    - Backend `session.controller.js#L37` destructures `const { note } = req.body;`! So `rejectionNote` is ignored unless the controller reads `req.body.rejectionNote || req.body.note`.
  - **Frontend Gap:** Neither `App.tsx`, `navigation.ts`, nor `pages/admin/*` has a Sessions page or a Bootcamp Detail view! `AdminBootcamps.tsx` only has a tiny summary `Details` modal (`#L690-L745`) showing counts (`Enrollments`, `Sessions`, `Tasks`), with no way to inspect sessions, attendance, or approve/reject sessions.
- **Recommended Approach (Simpler & DRYer than cloning pages):**
  1. **Do NOT clone `InstructorSessions.tsx` or `StudentSessions.tsx` verbatim.** Instead:
     - **Add `/dashboard/admin/sessions` (`AdminSessions.tsx`)** in `App.tsx` and `divisionAdminNav` / `superAdminNav` (`navigation.ts`):
       - Shows a **Pending Approval Queue** (with instructor name, bootcamp title, date/time, venue, overlap warning if any, and direct **Approve** button + inline/optional **Reject** note popover/action — separate from applicant screening!).
       - Includes a bootcamp filter + status tabs (`PENDING`, `APPROVED`, `COMPLETED`, `REJECTED`, `CANCELLED`), and ability to inspect a session's attendance summary (`attendanceService.getSessionAttendance(sess.id)`).
     - **Add `/dashboard/admin/bootcamps/:bootcampId` (`AdminBootcampDetail.tsx`)** linked from a `"Manage Cohort"` / clickable card action in `AdminBootcamps.tsx`:
       - Tabbed interior view for a single Bootcamp: **Sessions** (with Approve/Reject/Cancel + Attendance Roster drawer), **Enrollments** (direct Admit/Reject for `APPLICANT`), **Tasks & Submissions**, and **Induction Leaderboard** (connecting Issue 2.9 cleanly in one place!).
  2. Fix `session.controller.js#L37` to read `const note = req.body.rejectionNote ?? req.body.note;` so rejection reasons persist.
- **Testing Seam:** Backend test for `reject` accepting `rejectionNote` + `session.service.js` `approveSession` overlap re-check; frontend `navigation.test.ts` asserting `'Sessions'` in `DIVISION_ADMIN` nav.

---

### Issue 2.9 — No Route or UI for `'Induction Review & Override'`
- **Issue:** "there is no gateway or route to access 'Induction Review & Override' to check leaderboards of completed bootcamps and other datas."
- **Current State & Root Cause:**
  - **Backend already exists:**
    - `GET /api/induction/leaderboard/:bootcampId` (`induction.routes.js#L10-L25`, `induction.service.js#L89-L174`) computes attendance rate, individual task avg, group milestone avg, peer review avg, weighted score, rank, and `RECOMMENDED_PASS` / `RECOMMENDED_FAIL` (cutoff 75).
    - `POST /api/induction/decide` (`induction.routes.js#L28-L43`, `induction.service.js#L176-L251`) records `INDUCTED` / `NOT_INDUCTED` + optional `overrideNote` (per `ADR-0008`).
  - **Frontend service already exists:** [`inductionService`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/services/index.ts#L92-L102) has `getLeaderboard(bootcampId)` and `recordDecision(payload)`.
  - **Three Concrete Bugs Blocking It:**
    1. **No page or route exists** in `App.tsx` or `navigation.ts` for Induction Review & Override.
    2. **Payload field mismatch (`services/index.ts#L99` vs `induction.controller.js#L18`):** Frontend sends `{ enrollmentId, decision, note }`; backend reads `{ enrollmentId, decision, overrideNote }` — so `overrideNote` is silently dropped!
    3. **Hardcoded score & missing `enrollmentId` / status in leaderboard (`induction.service.js#L18-L25, L189`):**
       - `buildRankedLeaderboard()` omits `enrollmentId` and existing `inductionDecision` from the returned item objects (`#L18-L25`), making it impossible for the frontend table to pass `enrollmentId` to `POST /api/induction/decide` or display already-recorded decisions!
       - `computeBootcampLeaderboard()` (`#L94`) filters `enrollments: { where: { status: "STUDENT" } }` — so once a student is decided (`INDUCTED` or `NOT_INDUCTED`), they **disappear** from the leaderboard on reload!
       - `recordDecisionAction()` (`#L189`) hardcodes `const computedScore = 80; // or from current signals` instead of computing the student's actual Weighted Score!
       - `recordDecisionAction()` (`#L235, L243`) writes `role: "STUDENT"` with `DIVISION` scope instead of `DIVISION_MEMBER` (because `Role` enum in `schema.prisma#L15-L21` lacks `DIVISION_MEMBER`).
- **Recommended Approach:**
  1. **Backend fixes (`induction.service.js`, `induction.controller.js`, `schema.prisma`):**
     - Include `enrollmentId`, `currentStatus: enrollment.status`, and `inductionDecision` in `buildRankedLeaderboard()` output, and query `status: { in: ["STUDENT", "INDUCTED", "NOT_INDUCTED"] }` in `computeBootcampLeaderboard()`.
     - Replace `const computedScore = 80` in `recordDecisionAction()` with actual weighted score computation and create an `AuditLog` entry (`ADR-0008` consequence #3).
     - Accept `overrideNote ?? note` in `induction.controller.js#L18`.
     - Resolve `DIVISION_MEMBER` in `schema.prisma` `enum Role` (requires migration) or confirm via `/domain-modeling`.
  2. **Frontend (`AdminInduction.tsx` + route `/dashboard/admin/induction` + `navigation.ts`):**
     - Add `"Induction"` to `divisionAdminNav` & `superAdminNav`, and also link directly from `AdminBootcampDetail` / `AdminBootcamps` for `COMPLETED` bootcamps.
     - Build `AdminInduction.tsx`: Bootcamp selector (prioritizing `COMPLETED` / `ACTIVE` bootcamps), ranked leaderboard table showing the 4 signal scores, Weighted Score, recommendation badge (`>= 75%` per `ADR-0008`, never auto-inducting), current `InductionDecision`, and `Induct` / `Decline` buttons with optional override note input.
- **Testing Seam:** Extend [`backend/tests/induction.service.test.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/induction.service.test.js) to verify `enrollmentId` is returned, `computedScoreAtDecision` is real (not `80`), and `AuditLog` is written.

---

## Section 3 — Instructor (`docs/issues.md` lines 34–43)

### Issue 3.1 — Wrong Icon for Sessions Card / Nav (`FolderKanban` → Document/Page/Calendar Icon)
- **Issue:** "the icon for the sessions card in the dashboard is wrong. it's currently a folder. should be a page or some better related icon."
- **Current State & Root Cause:**
  - [`InstructorDashboard.tsx#L4, L74`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/instructor/InstructorDashboard.tsx#L74) uses `<FolderKanban className="h-5 w-5 text-blue-500" />` for `"Scheduled Sessions"`.
  - [`navigation.ts#L87, L121`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/config/navigation.ts#L87) and [`InstructorSessions.tsx#L3, L205`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/instructor/InstructorSessions.tsx#L205) also use `FolderKanban` for Sessions (in both Instructor and Student sidebars).
- **Recommended Approach:**
  - Replace `FolderKanban` with `CalendarDays` or `BookOpenCheck` / `FileText` (matching Lucide icons already imported in `navigation.ts` and `StudentDashboard.tsx#L70`, which already uses `Calendar` for sessions). Updating `InstructorDashboard.tsx`, `InstructorSessions.tsx`, and `navigation.ts` keeps Instructor and Student session icons consistent.
- **Testing Seam:** Simple render assertion or icon check if desired.

---

### Issues 3.2 & 3.3 — Non-User-Friendly Toast Error on Session Creation (`POST /api/sessions/propose`)
- **Issue:**
  - "creating a session with a past date shows an error that is not user friendly in a toast. fix: convert the toasts text to a user friendly error text."
  - "session creation using `'http://localhost:5000/api/sessions/propose'` outputs the above non-user friendly error."
- **Current State & Root Cause (Two Compounding Bugs):**
  1. **Time-only string sent as `DateTime` (`InstructorSessions.tsx#L42-L50, L99-L105`):**
     - The modal collects `date` (`"YYYY-MM-DD"`), `startTime` (`"HH:mm"`), and `endTime` (`"HH:mm"`), and sends them raw to `POST /api/sessions/propose`!
     - [`session.service.js#L26-L27, L95-L96`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/sessions/session.service.js#L26-L38) passes `"HH:mm"` directly to `new Date("14:00")`, producing `Invalid Date` (`NaN`)!
     - Because `NaN < 1800000` and `NaN < Date.now() + ...` evaluate to **`false`**, `validateSessionTiming()` silently passes `Invalid Date` straight to `prisma.session.create()`, which throws a massive multi-line `PrismaClientValidationError` (`Invalid prisma.session.create() invocation... Provided Date object is invalid...`) that [`error.middleware.js#L11`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/middleware/error.middleware.js#L11) sends verbatim to the frontend toast!
  2. **Past/Invalid date UX & validation:**
     - Even after combining `date + startTime` into valid ISO timestamps, `validateSessionTiming()` (`#L36-L38`) rejects past or <1h dates with `"Sessions must be scheduled at least 1 hour in advance"`, while `InstructorSessions.tsx` does no client-side validation (no `min` date, no `startTime`/`endTime` required check) and [`session.validation.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/sessions/session.validation.js) is an **empty 0-byte file**!
     - Also, [`InstructorSessions.tsx#L233-L238`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/instructor/InstructorSessions.tsx#L233-L238) displays `sess.date` (which does not exist in Prisma `Session`) and raw `sess.startTime` ISO strings instead of formatting `new Date(sess.startTime)`.
- **Recommended Approach:**
  1. **Frontend (`InstructorSessions.tsx`):**
     - Combine `date` + `startTime` and `date` + `endTime` into proper ISO timestamps (`new Date(`${date}T${startTime}`).toISOString()`) before calling `sessionsService.createSession`, validate required `date`/`startTime`/`endTime` and `endTime > startTime` / future time client-side, and format `sess.startTime` / `sess.endTime` with `toLocaleDateString()` / `toLocaleTimeString()` in the list.
     - Add a shared frontend error-message helper (e.g., mapping technical/409/400 messages cleanly and stripping unexpected stack/Prisma text).
  2. **Backend (`session.service.js` + `error.middleware.js`):**
     - In `validateSessionTiming()` (`session.service.js#L26`): explicitly check `if (isNaN(start) || isNaN(end)) throw buildError("Please provide valid start and end dates/times.", 400);` and `if (start < Date.now()) throw buildError("Cannot schedule a session in the past. Please choose a future date and time.", 400);` (before the 1-hour advance check).
     - In [`error.middleware.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/middleware/error.middleware.js): sanitize unhandled 500 / `PrismaClientValidationError` messages so raw Prisma query dumps never leak to API responses/toasts.
- **Testing Seam:** Extend [`backend/tests/session.timing.test.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/session.timing.test.js) with `Invalid Date` / `"14:00"` and past-date test cases.

---

### Issue 3.4 — Stateless Attendance PIN Generation (Show Active PIN In-Place per Session)
- **Issue:** "the attendance key generation for a session is stateless. fix: once one pin is created, hide the create pin button for that session only and instead display the pin inplace of the button."
- **Current State & Root Cause:**
  - **Good news on Backend:** [`session.service.js#L164`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/sessions/session.service.js#L164) ALREADY includes `attendanceCode: true` in `getSessions`! So each `Session` returned by `GET /api/sessions` already carries `attendanceCode: { id, sessionId, code, windowMinutes, openedAt, expiresAt }` if a PIN was created! (Note: [`types/session.ts#L6-L27`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/types/session.ts#L6-L27) simply forgot to declare `attendanceCode?: AttendanceCode | null` on the `Session` interface!)
  - **Frontend Gap ([`InstructorSessions.tsx#L126-L148, L250-L260`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/instructor/InstructorSessions.tsx#L250-L260)):**
    - `InstructorSessions.tsx` always renders `<Button>Open Attendance PIN</Button>` for every session, never checks `sess.attendanceCode`, and after `handleOpenAttendancePin(sess)` succeeds, only stores `activePinData` in transient modal state without updating `sessions` state or refreshing from the server!
- **Recommended Approach:**
  - Add `attendanceCode?: AttendanceCode | null` to `Session` in [`types/session.ts`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/types/session.ts).
  - In `InstructorSessions.tsx`, derive whether `sess.attendanceCode` exists and is unexpired (`new Date(sess.attendanceCode.expiresAt).getTime() > Date.now()`):
    - **If active PIN exists:** hide `"Open Attendance PIN"` and render an inline PIN pill/badge (`PIN: A7X9Q` + copy icon + expiry time) in place of the button.
    - **If expired:** show `"Reopen PIN"` (since `attendance.service.js#L110` uses `upsert` on `sessionId`, regenerating updates the expired code cleanly).
    - **If `sess.status !== 'APPROVED'`:** disable/hide PIN generation (note: backend `openWindow` in `attendance.service.js#L101` does not even check `session.status === 'APPROVED'` — adding that guard prevents opening PINs on `PENDING`/`REJECTED`/`CANCELLED` sessions!).
    - Update the specific `Session` in local `sessions` state immediately when `openWindow` returns `{ code, windowMinutes, expiresAt }` so no full-page reload is needed.
- **Testing Seam:** `backend/tests/attendance.service.test.js` (guarding `openWindow` on `APPROVED` sessions) + frontend component test for `InstructorSessions`.

---

### Issue 3.5 — `'EXCUSED'` Attendance Requires a Note Even When Note Is Entered
- **Issue:** "the 'excused' state of attendance requires a note even when an instructor is writing the note for it."
- **Current State & Root Cause:**
  - [`InstructorAttendance.tsx#L97-L102`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/instructor/InstructorAttendance.tsx#L97-L102) and [`attendance.service.ts#L27-L29`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/services/attendance.service.ts#L27-L29) send:
    `{ sessionId, userId, status, overrideNote }`.
  - [`attendance.controller.js#L39-L47`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/attendance/attendance.controller.js#L39-L47) destructures:
    `const { sessionId, userId, status, note } = req.body;` — completely ignoring `overrideNote`!
  - So `note` arrives as `undefined` in `attendance.service.js:overrideAttendanceRecord` (`#L88-L90`), triggering `"A note is required when marking attendance as EXCUSED"` (400) even when the instructor filled out the textarea!
- **Recommended Approach:**
  - **Backend (`attendance.controller.js#L39`):** Read `const effectiveNote = overrideNote ?? note;` (accepting both `overrideNote` and `note`).
  - **Frontend (`InstructorAttendance.tsx#L91-L102, L271`):** Mark the Justification Note field as required (`required={newStatus === 'EXCUSED'}`) when `EXCUSED` is selected and validate `!overrideNote.trim()` before submitting so the user gets immediate inline feedback.
- **Testing Seam:** Add a controller/service integration test in [`backend/tests/attendance.service.test.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/attendance.service.test.js) verifying `overrideNote` is accepted.

---

### Issue 3.6 — Missing `milestoneNumber` Field When Creating a `GROUP_MILESTONE` Task
- **Issue:** "when creating a group milestone, a milestoneNumber is required but the form itself doesn't have a field to insert it."
- **Current State & Root Cause:**
  - [`task.service.js#L56-L63`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/tasks/task.service.js#L56-L63) strictly enforces:
    `if (normalizedType === "GROUP_MILESTONE") { if (milestoneNumber === null || milestoneNumber === undefined) throw buildError("milestoneNumber is required for GROUP_MILESTONE tasks", 400); ... }`
  - [`InstructorTasks.tsx#L43-L51, L283-L292`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/instructor/InstructorTasks.tsx#L43-L51) includes `type: 'INDIVIDUAL' | 'GROUP_MILESTONE'`, but `taskForm` has **no** `milestoneNumber` (or `peerReviewRequired`) field, and sends `milestoneNumber: undefined`, guaranteeing a 400 failure for every `GROUP_MILESTONE` task!
- **Recommended Approach:**
  - Add `milestoneNumber: 1` (and optionally `peerReviewRequired: true`) to `taskForm` in [`InstructorTasks.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/instructor/InstructorTasks.tsx).
  - Conditionally render `<FormField label="Milestone Number" required>` (`<Input type="number" min={1} step={1} ... />`) whenever `taskForm.type === 'GROUP_MILESTONE'` (auto-defaulting to `(existingGroupMilestonesForBootcamp.length + 1)` as a helpful suggestion), and pass `milestoneNumber: taskForm.type === 'GROUP_MILESTONE' ? Number(taskForm.milestoneNumber) : undefined` in `createTask()`.
- **Testing Seam:** Existing [`backend/tests/task.service.test.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/task.service.test.js) + frontend form validation test.

---

### Issue 3.7 — Publishing a Resource Always Fails (`"Failed to publish resource"`)
- **Issue:** "publishing a resource is not possible. shows a failed to publish resource error."
- **Current State & Root Cause (3 Compounding Bugs):**
  1. **No `sessionId` in `InstructorResources.tsx`:**
     - [`InstructorResources.tsx#L43, L67`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/instructor/InstructorResources.tsx#L67) calls `resourcesService.getResources()` (returns `[]` immediately because `!sessionId` in [`services/index.ts#L39`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/services/index.ts#L39)) and `resourcesService.uploadResource(formData)` **without** `sessionId`, causing [`services/index.ts#L48`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/services/index.ts#L48) to synchronously throw `new Error('sessionId is required to upload a resource')`!
  2. **URL vs. File Mismatch (`resource.controller.js#L15-L41` vs `InstructorResources.tsx#L182-L189`):**
     - `InstructorResources.tsx` only collects an `External URL / Repo Link` (`formData.append('url', ...)`), with no `<input type="file" />`.
     - [`resource.controller.js#L20-L22`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/resources/resource.controller.js#L20-L22) unconditionally rejects requests without `req.file` (`400: "No file provided"`), ignores `url`/`externalUrl`/`bootcampId`/`type`, and writes uploads to `"uploads/"` (which may fail if `uploads/` directory doesn't exist, and doesn't serve static files or link `externalUrl`). Note [`schema.prisma#L398-L413`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L398-L413) already has `bootcampId?`, `sessionId?`, `fileUrl?`, and `externalUrl?`!
  3. **Student Resources Also Empty (`StudentResources.tsx#L33`):**
     - [`StudentResources.tsx#L33`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentResources.tsx#L33) calls `resourcesService.getResources()` with no `sessionId` (`[]` always), and renders `res.url` while the DB stores `fileUrl` / `externalUrl`.
  4. **Missing Scope Check (`resource.routes.js#L24-L32`):**
     - `POST /resources/session/:sessionId` uses `roleGuard(["ADMIN", "INSTRUCTOR"])` without `scopeGuard`, and `GET /resources/session/:sessionId` has no bootcamp/enrollment scope check.
- **Recommended Approach:**
  1. **Backend (`resource.routes.js`, `resource.controller.js`):**
     - Add `GET /api/resources` (scoped via `resolveVisibleBootcampIds()` across the user's bootcamps/sessions) and `GET /api/resources/bootcamp/:bootcampId` so both `InstructorResources` and `StudentResources` can list all resources for their bootcamps without needing to pick one session at a time!
     - Update `POST /api/resources/session/:sessionId` (and optionally `POST /api/resources` accepting `bootcampId` and/or `sessionId`) with `scopeGuard` (`INSTRUCTOR` on `BOOTCAMP` scope): allow **either** a file upload (`req.file`, ensuring `fs.mkdirSync('uploads', { recursive: true })`) **or** an `externalUrl` (`req.body.externalUrl || req.body.url`), populating `bootcampId` from the session if `sessionId` is given, and returning consistent `url: r.externalUrl || r.fileUrl` (or exposing `externalUrl` & `fileUrl` cleanly).
     - Update `downloadResource` (`#L43-L67`) to send the file via `res.download(...)` when `resource.fileUrl` is set.
  2. **Frontend (`InstructorResources.tsx`, `StudentResources.tsx`, `services/index.ts`):**
     - Add a **Bootcamp** and **Session** selector to `InstructorResources.tsx` (matching `InstructorAttendance.tsx`), plus optional file upload alongside external URL.
     - Wire `getResources(bootcampId?, sessionId?)` to `GET /api/resources` so both Instructor and Student resource libraries actually populate!
- **Testing Seam:** New backend test `backend/tests/resource.controller.test.js` covering externalUrl creation without `req.file`, missing both `file` and `externalUrl` → 400, and scoped listing.

---

## Section 4 — Student (`docs/issues.md` lines 44–50)

### Issues 4.1 & 4.2 — Clickable Bootcamp Card → Dedicated Bootcamp Page (Sessions Without Filter + Moved Signal Weights)
- **Issue 4.1:** "The card for a specific bootcamp has a text(`open cohort sessions`, which should be refined to something like `open` or an icon representing open) leads to the same sessions and attendance page which uses a filter to distinguish between bootcamp sessions. my recommended solution is that each bootcamp should be a clickable card where onclick should route to a that specific bootcamps page where the session of that bootcamp only are listed there without any filter for all sessions."
- **Issue 4.2:** "linked from above issue, move the 'Induction Signal Allocation' section in the bootcamp card to the next routed page where it leads too and remove it to simplify the bootcamp card."
- **Current State & Root Cause:**
  - [`StudentBootcamps.tsx#L78-L143`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentBootcamps.tsx#L78-L143) currently renders a bulky card with the full `"Induction Signal Allocation"` 4-weight grid (`#L114-L125`) and a footer button `"Open Cohort Sessions"` navigating to `/dashboard/student/sessions?bootcampId=${bc.id}` (`#L135`).
  - [`StudentSessions.tsx#L301-L318`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentSessions.tsx#L301-L318) still shows the `"All My Bootcamps"` filter dropdown and mixes sessions across cohorts.
  - Meanwhile, [`sessionsService.getSessionsByBootcamp(bootcampId)`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/services/sessions.service.ts#L11-L15) (`GET /api/sessions/bootcamp/:bootcampId`) already exists!
- **Feasibility & Recommended Approach:**
  - **100% feasible and matches `ui ux inspiration dashboard.png`!** Look at the inspiration PNG's `"Recent enrolled course"` cards: each card is a clean clickable tile with only an icon badge, title, and compact progress indicator — zero cluttered weight tables.
  - **Recommended Implementation:**
    1. Add route `/dashboard/student/bootcamps/:bootcampId` (`StudentBootcampDetail.tsx`) in [`App.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/App.tsx#L163). (Extends `ADR-0011` cleanly inside `/dashboard/student/*`).
    2. Simplify `StudentBootcamps.tsx` cards: remove the `"Induction Signal Allocation"` box and `"Open Cohort Sessions"` text; make the entire `<Card>` clickable (`navigate('/dashboard/student/bootcamps/' + bc.id)`) with a subtle `"Open"` / `ArrowUpRight` icon indicator on hover.
    3. On `StudentBootcampDetail.tsx`: include a crisp `"Back to Bootcamps"` link, bootcamp overview header + the moved **"Induction Signal Allocation"** breakdown (compact horizontal bar/pills), and **only** that bootcamp's sessions (fetched via `sessionsService.getSessionsByBootcamp(bootcampId)` + `attendanceService.getMyAttendance()` + session-scoped PIN check-in card) **with zero global bootcamp filter**.
    4. Keep `/dashboard/student/sessions` (`StudentSessions.tsx`) in the sidebar as the student's cross-cohort schedule/PIN check-in view.
- **Testing Seam:** Frontend route & component test verifying `StudentBootcamps` cards exclude `COMPLETED`/`ARCHIVED` (Issue 4.5) and navigate to `/dashboard/student/bootcamps/:bootcampId`.

---

### Issue 4.3 — Student Group Page: Show Teammate Public Contact Info (`email`, `telegramUsername`)
- **Issue:** "insides the group page, the team members cards should have a show icon where onclick or when card of student itself is clicked, it shoulds public info of that team member like their email and telegram username to contact them."
- **Current State & Root Cause (Backend Data Missing!):**
  - [`StudentGroups.tsx#L99-L119`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentGroups.tsx#L99-L119) renders each teammate's avatar, `fullName`, and `Team Lead / Member` — with no click handler, no expand/eye icon, and no `email` / `telegramUsername` displayed.
  - **Hidden Backend Gap:** Look at [`group.service.js#L165-L178`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/groups/group.service.js#L165-L178):
    ```js
    user: { select: { id: true, fullName: true, email: true, universityId: true } }
    ```
    **`telegramUsername` is NOT selected in `getGroupsByBootcamp`!** So even if the frontend tries to show `member.user?.telegramUsername`, it is always `undefined`!
  - *(Also note a secondary bug in [`StudentGroups.tsx#L40-L43`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentGroups.tsx#L40-L43): it only loads groups for `(valid[0] || enrList[0]).bootcampId`, ignoring if a student is in multiple bootcamps.)*
- **Recommended Approach:**
  1. **Backend (`group.service.js#L171`):** Add `telegramUsername: true` (and `department: true` if helpful; never sensitive fields like `passwordHash` or `telegramChatId`) to `user: { select: ... }` in `getGroupsByBootcamp`, and add an enrollment/scope check on `GET /api/groups/bootcamp/:bootcampId` (`group.routes.js`).
  2. **Frontend (`StudentGroups.tsx`):** Add a subtle `Eye` / `Info` icon button (or clickable member card) that toggles an inline contact panel or lightweight popover/modal showing `email` (`mailto:` link) and `@telegramUsername` (`https://t.me/<username>` link, stripping leading `@`).
- **Testing Seam:** Extend [`backend/tests/group.service.test.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/group.service.test.js) to assert `telegramUsername` and `email` are projected (and `passwordHash` / `refreshTokenHash` are excluded).

---

### Issue 4.4 — Remove Moving Circle/Floating Icon Next to Aggregate Index in Progress Page
- **Issue:** "remove the moving circle icon next to the aggregate index in the progress page."
- **Current State & Root Cause:**
  - [`StudentProgress.tsx#L150-L152`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentProgress.tsx#L150-L152) renders:
    ```tsx
    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] animate-bms-float">
      <Award className="h-6 w-6" />
    </div>
    ```
  - Note: [`StudentProgress.tsx#L65-L73`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentProgress.tsx#L65-L73) also silently falls back to fake hardcoded metrics (`85 / 90 / 88 / 88`) on API failure, and [`progress.service.js#L57`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/progress/progress.service.js#L57) hardcodes `0.3 / 0.4 / 0.3` weights instead of reading the bootcamp's configured weights.
- **Recommended Approach:**
  - Delete lines 150–152 (the `animate-bms-float` `<Award />` badge container) from `StudentProgress.tsx` — keeping just the clean `Aggregate Index` percentage readout. (Optionally fix the fake fallback catch block to show an error/empty state rather than misleading hardcoded `88%` scores.)
- **Testing Seam:** Render test on `StudentProgress` asserting `.animate-bms-float` is not present.

---

### Issue 4.5 — Hide `ARCHIVED` and `COMPLETED` Bootcamps for Students
- **Issue:** "archieved and completed bootcamps should be hidden for students since they don't need it."
- **Current State & Root Cause:**
  - [`enrollment.service.js#L106-L120`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/enrollments/enrollment.service.js#L106-L120) (`getMyEnrollments`) returns every `Enrollment` regardless of `bootcamp.status`.
  - [`StudentBootcamps.tsx#L34-L37`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentBootcamps.tsx#L34-L37), [`StudentDashboard.tsx#L46-L50`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentDashboard.tsx#L46-L50), [`StudentSessions.tsx#L85-L92`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentSessions.tsx#L85-L92), and [`StudentProgress.tsx#L42-L46`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/student/StudentProgress.tsx#L42-L46) only filter by `enrollment.status` (`STUDENT` / `INDUCTED`) — they **never** check `enr.bootcamp?.status` (`COMPLETED` / `ARCHIVED`), and worse, they fall back to `active.length > 0 ? active : data` (which exposes `APPLICANT` / `APPLICANT_REJECTED` / `DROPPED` enrollments if the student has zero active ones!).
  - Similarly, [`GuestDashboard.tsx#L70-L74`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/guest/GuestDashboard.tsx#L70-L74) displays `COMPLETED` and `ARCHIVED` bootcamps with disabled `"Applications Closed"` buttons.
  - Also in [`scopeVisibility.js#L54-L67`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/utils/scopeVisibility.js#L54-L67), `STUDENT` visibility includes `status: { in: ["STUDENT", "INDUCTED"] }` without excluding `ARCHIVED`/`COMPLETED` bootcamps.
- **Recommended Approach:**
  - **Frontend:** Filter out enrollments where `['COMPLETED', 'ARCHIVED'].includes(enr.bootcamp?.status?.toUpperCase() || '')` in `StudentBootcamps.tsx`, `StudentDashboard.tsx`, `StudentSessions.tsx` (bootcamp selector + session filtering), and `StudentGroups.tsx`, **and remove the `active.length > 0 ? active : data` fallback** in `StudentBootcamps.tsx` / `StudentDashboard.tsx` so rejected/dropped/completed cohorts don't leak back in when active list is empty. (On `StudentProgress.tsx`, consider whether `COMPLETED` bootcamps should remain viewable if the student wants to check final outcome, or hide both `COMPLETED`/`ARCHIVED` consistently per user request — worth confirming in `/grill-with-docs`.)
  - **Backend (`enrollment.controller.js` / `scopeVisibility.js`):** Optionally support `?activeOnly=true` on `GET /api/enrollments/me` and exclude `ARCHIVED` bootcamps from `STUDENT` `resolveVisibleBootcampIds` so old sessions/tasks don't clutter active student feeds.
- **Testing Seam:** Unit test on shared helper `filterActiveStudentEnrollments(enrollments)` + `scope.visibility.test.js`.

---

## Consolidated Action & Priority Matrix

| # | Issue Summary | Layer | Primary Files | Recommended Fix Summary |
|---|---|---|---|---|
| **1.5–1.7** | Guest admission 400 error, modal removal, missing `STUDENT` role assignment | Backend + Frontend | `bootcamp.controller.js`, `bootcamp.service.js`, `AdminEnrollments.tsx`, `enrollments.service.ts` | Align `decision`/`status` payload; upsert `UserRoleAssignment (STUDENT, BOOTCAMP)` + check `enrollment.bootcampId === req.params.id` in `$transaction`; remove modal; show Admit/Reject only for `APPLICANT`. |
| **2.1–2.6** | Division Admin RBAC leaks (Divisions, Bootcamps, Users, Audit Log, Dashboard) | Backend + Frontend | `navigation.ts`, `App.tsx`, `ProtectedRoute.tsx`, `AdminDashboard.tsx`, `AdminDivisions.tsx`, `AdminBootcamps.tsx`, `AdminEnrollments.tsx`, `AdminUsers.tsx`, `bootcamp.route.js`, `user.controller.js`, `user.service.js` | Split `superAdminNav` / `divisionAdminNav`; enforce `<ProtectedRoute requiredRole="SUPER_ADMIN">`; scope `GET /api/users` & `PUT /api/users/:id` to Division; add managed bootcamp scoping + `GET /api/enrollments/division/:divisionId`; replace Division Admin dashboard cards with Division Applicants + Pending Sessions. |
| **2.7–2.9** | Division Admin Sessions Approval, Bootcamp Interior, Induction Review | Backend + Frontend | `session.controller.js`, `induction.controller.js`, `induction.service.js`, `schema.prisma`, `services/index.ts`, `App.tsx`, `navigation.ts`, new `AdminSessions.tsx`, `AdminBootcampDetail.tsx`, `AdminInduction.tsx` | Fix `rejectionNote` & `overrideNote` field names; fix `buildRankedLeaderboard` (`enrollmentId`) & real score calculation in `recordDecisionAction`; add `AdminSessions`, `AdminBootcampDetail`, and `AdminInduction` views (no page cloning). |
| **3.2–3.3** | Session creation raw error toast / `"HH:mm"` `Invalid Date` | Backend + Frontend | `InstructorSessions.tsx`, `session.service.js`, `error.middleware.js` | Combine `date + time` → ISO in `InstructorSessions.tsx`; reject `isNaN(start/end)` & past dates cleanly in `validateSessionTiming()`; sanitize raw Prisma errors in `error.middleware.js`. |
| **3.4** | Stateless attendance PIN | Frontend (+ Backend guard) | `InstructorSessions.tsx`, `types/session.ts`, `attendance.service.js` | Render active `sess.attendanceCode.code` inline when unexpired; update local state on `openWindow`; guard `openWindow` to `APPROVED` sessions. |
| **3.5** | `EXCUSED` attendance note rejected | Backend + Frontend | `attendance.controller.js`, `InstructorAttendance.tsx` | Read `overrideNote ?? note` in controller; require note client-side when `EXCUSED` is selected. |
| **3.6** | Group milestone `milestoneNumber` missing | Frontend | `InstructorTasks.tsx` | Add `milestoneNumber` (and `peerReviewRequired`) inputs when `type === 'GROUP_MILESTONE'`. |
| **3.7** | Publishing resource fails | Backend + Frontend | `InstructorResources.tsx`, `StudentResources.tsx`, `services/index.ts`, `resource.routes.js`, `resource.controller.js` | Add `GET /api/resources` scoped listing; support `externalUrl` without requiring `req.file`; add bootcamp/session selector to `InstructorResources.tsx`; add `scopeGuard`. |
| **3.1** | Wrong session card/nav icon | Frontend | `InstructorDashboard.tsx`, `InstructorSessions.tsx`, `navigation.ts` | Replace `FolderKanban` with `CalendarDays` / `FileText`. |
| **4.1–4.2** | Student bootcamp card → detail page + move weights | Frontend | `StudentBootcamps.tsx`, `App.tsx`, new `StudentBootcampDetail.tsx` | Simplify card to clickable tile; move signal weights + bootcamp-only sessions/PIN check-in to `/dashboard/student/bootcamps/:bootcampId`. |
| **4.3** | Group member public contact info | Backend + Frontend | `group.service.js`, `StudentGroups.tsx` | Select `telegramUsername` in `getGroupsByBootcamp`; add toggle/info icon revealing `email` + `@telegramUsername`. |
| **4.4** | Remove moving circle next to Aggregate Index | Frontend | `StudentProgress.tsx` | Remove `.animate-bms-float` Award badge div. |
| **4.5** | Hide `ARCHIVED`/`COMPLETED` bootcamps for Students | Frontend (+ Backend) | `StudentBootcamps.tsx`, `StudentDashboard.tsx`, `StudentSessions.tsx`, `StudentProgress.tsx`, `scopeVisibility.js` | Filter out `COMPLETED`/`ARCHIVED` bootcamps and remove fallback showing rejected/dropped enrollments. |
| **1.1–1.4** | Livery UI polish, remove Breadcrumbs, clean `PageHeader` & `Card` | Frontend | `Navbar.tsx`, `Sidebar.tsx`, `DashboardLayout.tsx`, `PageHeader.tsx`, `card.tsx`, `index.css` | Remove `<Breadcrumbs />`; wire Notification Bell & fix `/profile` link; refine `Card` & `Sidebar` active pill per `ui-ux-improvement-plan.md` + inspiration PNG; shorten `PageHeader` copy. |
