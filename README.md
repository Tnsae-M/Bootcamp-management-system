# CSEC-ASTU Bootcamp Management System (BMS)

[![React 19](https://img.shields.io/badge/React-19.0.0-61dafb?logo=react&logoColor=black)](https://react.dev)
[![Vite 6](https://img.shields.io/badge/Vite-6.2.0-646cff?logo=vite&logoColor=white)](https://vitejs.dev)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind-v4.1.14-06b6d4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8.2-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Express](https://img.shields.io/badge/Express-5.2.1-000000?logo=express&logoColor=white)](https://expressjs.com)
[![Prisma ORM](https://img.shields.io/badge/Prisma-6.19.3-2d3748?logo=prisma&logoColor=white)](https://www.prisma.io)
[![Vitest](https://img.shields.io/badge/Vitest-4.1.10-6e9f18?logo=vitest&logoColor=white)](https://vitest.dev)
[![Tests Passing](https://img.shields.io/badge/Tests-239%20Passing-brightgreen)]()

The centralized bootcamp lifecycle management platform engineered for the **Computer Science & Engineering Community at Adama Science and Technology University (CSEC-ASTU)**.

BMS streamlines the operation of intensive multi-Division Bootcamps, enforces global Session no-overlap rules, manages configurable PIN-based Attendance windows, tracks Individual Tasks and Group Milestone Tasks, and computes transparent Induction recommendations using a 4-signal Weighted Score model.

---

## 🌟 Key Features

### 🎓 1. Multi-Division Specializations

- Division-scoped Bootcamp tracks:
  - **Competitive Programming:** ICPC problem-solving, algorithms, graph theory, dynamic programming.
  - **Cybersecurity:** Network security, web pentesting, cryptography, reverse engineering, CTF drills.
  - **Development:** Modern fullstack stacks, distributed systems, PostgreSQL, Docker, DevOps.
  - **Data Science:** Machine learning foundations, neural networks, data pipelines, model evaluation.

### ⏱️ 2. Dynamic Time-Sensitive Attendance Codes

- Instructors open configurable check-in windows (30-minute schema default, adjustable per Session) on `APPROVED` Sessions.
- Active PINs persist inline per Session on the Instructor Sessions view and transition to an `"Expired"` / `"Reopen PIN"` state once expired.
- Students check in during the window (`PRESENT`), after expiry (`LATE`), or receive automatic `ABSENT` records on close, with `EXCUSED` Instructor overrides requiring a justification note.

### 📊 3. 4-Signal Induction Engine

Transparent Weighted Score evaluation calculated against the CSEC Division Induction cutoff ($\ge 75\%$ recommendation threshold), while keeping final **Induction Decisions** (`INDUCTED` / `NOT_INDUCTED`) strictly human-approved with optional override notes and Audit Log records ([ADR-0008](docs/adr/0008-induction-is-human-decision.md)):

1. **Attendance Integrity (30% default weight):** Validated presence across approved Sessions.
2. **Individual Task Performance (40% default weight):** Laboratory task completion and instructor scores.
3. **Group Milestone Tasks (20% default weight):** Sequenced Capstone Project deliverables adjusted by peer ratings.
4. **Peer Review (10% default weight):** Anonymous peer contribution ratings within Capstone Groups.

### 🛡️ 4. Role-Partitioned Portals & Active Role Switcher

Partitioned portals under `/dashboard/:role/*` ([ADR-0011](docs/adr/0011-frontend-route-partitioning-by-role.md)) guarded by `ProtectedRoute` (`requiredRole`), paired with a shared authenticated **`/dashboard/profile`** route, wired Notification bell, and Livery-adapted two-tier UI styling ([ADR-0013](docs/adr/0013-two-tier-ui-deep-primitives.md), [UI/UX Improvement Plan](docs/ui-ux-improvement-plan.md)):

- **Guest Portal (`/dashboard/guest/*`):** Browse `OPEN` Bootcamps across Divisions, submit Applications, track screening outcomes, and manage profile settings. Retained alongside `STUDENT` upon admission ([ADR-0018](docs/adr/0018-division-member-and-guest-role-retention.md)), with `activeRole` auto-promoting from `GUEST` → `STUDENT`.
- **Student Portal (`/dashboard/student/*`):** Active-only Bootcamp dashboard (`COMPLETED`/`ARCHIVED` hidden), clickable Bootcamp tiles routing to `/dashboard/student/bootcamps/:bootcampId` (with moved Induction Signal Allocation and Bootcamp-scoped Sessions), cross-Bootcamp Session schedule & PIN check-in, Task submissions, 4-signal Progress tracking, Group view with member `email` and `@telegramUsername` reveal, and Bootcamp-wide Resources.
- **Instructor Portal (`/dashboard/instructor/*`):** Teaching hub scoped to assigned Bootcamps, Session proposals with ISO validation and global overlap enforcement ([ADR-0007](docs/adr/0007-sessions-are-globally-no-overlap.md)), persistent inline Attendance Codes, `INDIVIDUAL` and sequenced `GROUP_MILESTONE` Tasks (`milestoneNumber`), Submission grading, Attendance overrides, Groups, and Bootcamp-required Resources (file upload or external URL).
- **Admin Portal (`/dashboard/admin/*`):** Strictly partitioned between **Super Admin** (global oversight, Divisions CRUD, Audit Log, global Reports) and **Division Admin** (strictly scoped to their Division: Division Applicants queue with one-click Admit/Reject, Pending Session Approvals queue with schedule-conflict warnings at `/dashboard/admin/sessions`, tabbed Bootcamp detail view at `/dashboard/admin/bootcamps/:bootcampId`, Induction Review & Override at `/dashboard/admin/induction`, Division-scoped Users, and live Division Reports).

### 🔐 5. Hybrid Authentication Architecture

- **Short-Lived Access Tokens:** Kept strictly in memory via Redux Toolkit ([ADR-0012](docs/adr/0012-hybrid-auth-httponly-cookies.md)).
- **HttpOnly Refresh Cookies:** Protected with `SameSite=Lax` and `HttpOnly` flags, safeguarding against XSS.
- **Silent Refresh Queue:** Startup hydration via `GET /api/auth/session` and automatic token refresh on 401 API responses with concurrency request queuing.

---

## 🏛️ System Architecture

```mermaid
graph TD
    subgraph Client ["Frontend (React 19 + Vite 6 + Redux Toolkit)"]
        UI_Tier1["Tier 1 UI Primitives (Button, Modal, Card, Input)"]
        UI_Tier2["Tier 2 Domain Primitives (StatusBadge, PageHeader, StatGrid, DataTable)"]
        Router["React Router v7 (/dashboard/:role/* + /dashboard/profile)"]
        AxiosClient["Axios Client (withCredentials + X-Active-Role + Silent 401 Queue)"]
        ReduxStore["Redux Store (10 Feature Slices)"]
    end

    subgraph Server ["Backend (Node.js + Express)"]
        AuthMiddleware["Auth & Scope Guards (authGuard + roleGuard + scopeGuard)"]
        CookieParser["cookie-parser (httpOnly Refresh Cookie)"]
        Modules["19 Domain Modules (Auth, Divisions, Bootcamps, Enrollments, Sessions, Attendance, Tasks, Submissions, Groups, Feedback, Scoring, Progress, Induction, Resources, Notifications, Reports, Audit, Projects, Users)"]
        PrismaORM["Prisma Client"]
    end

    subgraph Database ["PostgreSQL"]
        DB[(BMS Database)]
    end

    Router --> UI_Tier2 --> UI_Tier1
    Router --> AxiosClient
    AxiosClient <-->|REST + Bearer Token + Cookie| Server
    Server --> AuthMiddleware --> Modules --> PrismaORM --> DB
```

---

## 📂 Repository Structure

```text
Bootcamp-management-system/
├── AGENTS.md                    # Agent issue-tracker, triage, and domain doc pointers
├── GLOSSARY.md                  # Canonical ubiquitous domain language
├── HANDOFF.md                   # Permanent agent session handoff & verification guide
├── README.md                    # Project documentation
├── backend/
│   ├── src/
│   │   ├── app.js               # Express application configuration
│   │   ├── config/              # Prisma and database connection
│   │   ├── middleware/          # Role guard, scope guard, rate limiter, error sanitizer
│   │   ├── modules/             # 19 domain modules (auth, bootcamps, divisions, enrollments, sessions, etc.)
│   │   ├── routes/              # Centralized API route index (/api/*)
│   │   └── utils/               # Scope visibility and shared backend helpers
│   ├── prisma/                  # Schema, SQL migrations (incl. DIVISION_MEMBER), and seed scripts
│   ├── tests/                   # 22 Vitest test suites (183 tests)
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── api/                 # Axios client with silent refresh queue and X-Active-Role header
│   │   ├── app/                 # Redux Toolkit store and typed hooks
│   │   ├── components/
│   │   │   ├── ui/              # Tier 1 UI primitives (button, input, modal, card, etc.)
│   │   │   ├── common/          # Tier 2 domain primitives (DataTable, Logo, PageHeader, StatGrid, StatusBadge)
│   │   │   ├── admin/           # Shared admin workflows (AdminSessionList, AdminInductionPanel, EnrollmentScreeningList)
│   │   │   ├── student/         # Shared student schedule/check-in components
│   │   │   ├── layout/          # Sidebar, Navbar, DashboardLayout, ProtectedRoute
│   │   │   └── theme/           # ThemeProvider, ThemeToggle (Light/Dark mode)
│   │   ├── config/              # Declarative role navigation seam (navigation.ts)
│   │   ├── features/            # 10 Redux feature slices
│   │   ├── pages/               # 38 role-partitioned pages (admin, auth, guest, instructor, public, student)
│   │   ├── services/            # Typed API services
│   │   ├── types/               # Canonical domain TypeScript models
│   │   ├── tests/               # 6 Vitest frontend unit suites (56 tests)
│   │   ├── utils/               # Scope filtering, session formatting, and resource helpers
│   │   ├── App.tsx              # React Router v7 route tree
│   │   └── main.tsx             # Application entrypoint
│   └── package.json
│
└── docs/
    ├── adr/                     # Architectural Decision Records (0004–0018)
    ├── agents/                  # Issue tracker, triage label, and domain doc specs
    ├── issues.md                # Manual testing findings
    ├── issues-feasibility-research.md
    └── ui-ux-improvement-plan.md
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js:** v18.0.0 or higher (v20+ recommended)
- **PostgreSQL:** Running on `127.0.0.1:5432`

### 1. Backend Setup

```powershell
cd backend
npm install

# Configure environment variables in backend/.env:
# DATABASE_URL="postgresql://user:password@localhost:5432/csec_bms?schema=public"
# JWT_SECRET="your-jwt-access-secret"
# JWT_REFRESH_SECRET="your-jwt-refresh-secret"
# PORT=5000

# Apply checked-in database migrations and regenerate Prisma Client
npx prisma migrate deploy
npx prisma generate

# (Optional) Seed initial data
npm run seed

# Start development server (Port 5000)
npm run dev
```

### 2. Frontend Setup

```powershell
cd ../frontend
npm install

# Start development server (Port 3000)
npm run dev
```

Visit **http://localhost:3000** in your browser.

---

## 🧪 Testing & Verification

Both frontend and backend are covered by automated Vitest unit/contract suites (239 total tests passing) alongside TypeScript and Vite production build checks:

### Running Backend Tests (183 tests)

```powershell
npm test --prefix backend
```

_Output: 22 test files passed, 183 passed out of 183 tests (using mocked/injected Prisma clients)._

### Running Frontend Tests (56 tests)

```powershell
npm test --prefix frontend
```

_Output: 6 test files passed, 56 passed out of 56 tests._

### Running Frontend Typecheck

```powershell
npm run lint --prefix frontend
```

_Output: `tsc --noEmit` exited with Code 0 (Zero errors)._

### Running Frontend Production Build

```powershell
npm run build --prefix frontend
```

_Output: All 1,960 modules transformed and built cleanly into `dist/`._

---

## 📜 Architectural Decision Records (ADRs)

| ADR                                                                           | Title                                 | Decision Summary                                                                                                                                                   |
| ----------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [ADR-0004](docs/adr/0004-bootcamp-is-the-core-unit.md)                        | Bootcamp as Core Unit                 | Bootcamps under Divisions own Sessions, Tasks, Groups, Enrollments, and Induction.                                                                                 |
| [ADR-0005](docs/adr/0005-roles-are-context-scoped.md)                         | Context-Scoped Roles                  | Role Assignments pair a Role with `GLOBAL`, `DIVISION`, or `BOOTCAMP` scope.                                                                                       |
| [ADR-0006](docs/adr/0006-postgresql-replaces-mongodb.md)                      | PostgreSQL & Prisma                   | Relational schema and Prisma ORM replace MongoDB/Mongoose.                                                                                                         |
| [ADR-0007](docs/adr/0007-sessions-are-globally-no-overlap.md)                 | Global No-Overlap Sessions            | Approved Sessions cannot overlap globally across Divisions.                                                                                                        |
| [ADR-0008](docs/adr/0008-induction-is-human-decision.md)                      | Human Induction Authority             | Weighted Scores serve as recommendations (`>= 75%`); Division Admins decide with Audit Log tracking.                                                               |
| [ADR-0009](docs/adr/0009-telegram-is-external-notification-channel.md)        | Telegram Notifications                | In-app Notifications persist; Telegram delivery is best-effort alongside them.                                                                                     |
| [ADR-0010](docs/adr/0010-frontend-state-management-rtk.md)                    | Frontend State Management             | Redux Toolkit (10 slices) + Axios client + typed async thunks.                                                                                                     |
| [ADR-0011](docs/adr/0011-frontend-route-partitioning-by-role.md)              | Route Partitioning by Role            | Distinct portals under `/dashboard/:role/*` with role guards and active role switching.                                                                            |
| [ADR-0012](docs/adr/0012-hybrid-auth-httponly-cookies.md)                     | Hybrid Authentication                 | `httpOnly` refresh token cookie + short-lived in-memory Bearer token with silent refresh queue.                                                                    |
| [ADR-0013](docs/adr/0013-two-tier-ui-deep-primitives.md)                      | Two-Tier UI Primitives                | Tier 1 (Radix/Tailwind base) + Tier 2 (deep domain primitives encapsulating domain mapping).                                                                       |
| [ADR-0015](docs/adr/0015-frontend-backend-route-alignment-audit.md)           | Route Alignment Audit                 | Cross-referenced frontend services against backend routes to eliminate 404 mismatches.                                                                             |
| [ADR-0016](docs/adr/0016-api-contract-audit-and-cleanup.md)                   | API Contract Cleanup                  | Aligned service contracts, removed dead aliases, and standardized uppercase role guards.                                                                           |
| [ADR-0017](docs/adr/0017-scoped-role-assignment-and-instructor-visibility.md) | Scoped Roles & Instructor Visibility  | Persisted scoped `UserRoleAssignment` mutations and `X-Active-Role` Bootcamp visibility filtering.                                                                 |
| [ADR-0018](docs/adr/0018-division-member-and-guest-role-retention.md)         | `DIVISION_MEMBER` & `GUEST` Retention | Added `DIVISION_MEMBER` to Prisma `Role` enum (without a 5th portal in v1) and retained `GUEST` alongside `STUDENT` on admission with `activeRole` auto-promotion. |

---

## 👥 Roles & Canonical Permissions

| Role                | Scope    | Key Capabilities                                                                                                                                                               |
| ------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **SUPER_ADMIN**     | Global   | Platform-wide governance, Division CRUD, Audit Log, global Reports, cross-Division user/role management.                                                                       |
| **DIVISION_ADMIN**  | Division | Launch Division Bootcamps, configure Induction weights, screen Applicants, approve/reject Sessions, manage Division Users & Reports, record Induction Decisions.               |
| **DIVISION_MEMBER** | Division | Earned recognition status granted upon formal Induction (`INDUCTED`); continues using `STUDENT`, `INSTRUCTOR`, or `GUEST` portals in v1.                                       |
| **INSTRUCTOR**      | Bootcamp | Propose Sessions, manage active/expired Attendance Codes, author `INDIVIDUAL` and `GROUP_MILESTONE` Tasks, grade Submissions, override Attendance, publish Bootcamp Resources. |
| **STUDENT**         | Bootcamp | View active Bootcamps and Signal Allocation, check in with Attendance Codes, submit Tasks, collaborate in Groups, track 4-signal Progress.                                     |
| **GUEST**           | Global   | Browse `OPEN` Bootcamps across Divisions, submit Applications, track screening status, manage profile (retained after `STUDENT` admission).                                    |

---

## 🤝 Community & Contributing

Built with ❤️ by and for the **Computer Science & Engineering Community (CSEC-ASTU)** at Adama Science and Technology University.

For guidelines, feature requests, or contributions, adhere to the CSEC-ASTU Code of Conduct, use [`GLOSSARY.md`](GLOSSARY.md) domain terminology, and coordinate with Division Admins.
