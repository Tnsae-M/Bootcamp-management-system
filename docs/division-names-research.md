# Division Names Alignment Research Report

**Generated:** 2026-12-06  
**Scope:** Primary-source investigation across `README.md`, `backend/prisma/`, `backend/src/`, `backend/tests/`, `frontend/src/`, and repository documentation to align all Division names with the canonical names in `README.md`.  
**Constraint:** Read-only investigation; no application code, Prisma schema/seed, database, or frontend files were modified.

---

## Executive Summary

Cross-referencing the canonical Division names in [`README.md`](file:///c:/web_dev_files/Bootcamp-management-system/README.md#L20-L27) against the entire codebase reveals **two primary runtime divergence points** plus supporting placeholders and documentation:

1. **Database Seed ([`backend/prisma/seed.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L83-L132)):**
   - Currently seeds `"Cybersecurity Division"`, `"Development Division"`, `"Competitive Programming Division"`, and `"Applied AI Division"` (slug `"applied-ai"`).
   - None of the four seeded `Division.name` values match `README.md` (three carry a `" Division"` suffix, and the fourth uses `"Applied AI Division"` + slug `"applied-ai"` instead of `"Data Science"`).
2. **Public Landing Page ([`frontend/src/pages/LandingPage.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/LandingPage.tsx#L27-L60)):**
   - Does **not** fetch divisions from the backend API (and `GET /api/divisions` currently requires `authGuard`).
   - Renders a hardcoded `tracks` array with the **pre-diff** `README.md` names: `'Competitive Programming'`, `'Cybersecurity & Defense'`, `'Software Engineering & Web'`, and `'Applied AI & Data Science'`.

All authenticated frontend views and backend API modules/tests read `division.name` and `division.slug` dynamically from the database and contain **no** slug- or name-keyed icon/color lookup maps.

---

## 1. Canonical Target Names (`README.md`)

Comparing the working tree diff (`git diff README.md`) and [`README.md`](file:///c:/web_dev_files/Bootcamp-management-system/README.md#L20-L27) establishes the exact canonical target names:

| Previous `README.md` Name | Canonical Target `README.md` Name | Source Line |
|---|---|---|
| `Competitive Programming` | **`Competitive Programming`** *(unchanged)* | [`README.md#L23`](file:///c:/web_dev_files/Bootcamp-management-system/README.md#L23) |
| `Cybersecurity & Defense` | **`Cybersecurity`** | [`README.md#L24`](file:///c:/web_dev_files/Bootcamp-management-system/README.md#L24) |
| `Software Engineering & Web` | **`Development`** | [`README.md#L25`](file:///c:/web_dev_files/Bootcamp-management-system/README.md#L25) |
| `Applied AI & Data Science` | **`Data Science`** | [`README.md#L26`](file:///c:/web_dev_files/Bootcamp-management-system/README.md#L26) |

> **Note:** [`SRS.md#L19`](file:///c:/web_dev_files/Bootcamp-management-system/SRS.md#L19) already lists `Data Science`, `Development`, `CPD`, and `Cybersecurity`.

---

## 2. Prisma Schema, Migrations, Seed & Existing DB State (`backend/prisma/`)

### 2.1 `Division` Model & Relations (`backend/prisma/schema.prisma`)

In [`backend/prisma/schema.prisma`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L144-L153):

- `id String @id @default(uuid())` ([`schema.prisma#L145`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L145))
- `name String @unique` ([`schema.prisma#L146`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L146))
- `slug String @unique` ([`schema.prisma#L147`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L147))
- `description String?` ([`schema.prisma#L148`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L148))
- `isArchived Boolean @default(false)` ([`schema.prisma#L149`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L149))
- `createdAt DateTime @default(now())` ([`schema.prisma#L150`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L150))
- `bootcamps Bootcamp[]` ([`schema.prisma#L152`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L152))

References to `Division.id` across the schema:
- **`Bootcamp.divisionId`** ([`schema.prisma#L159`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L159), relation at [`#L178`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L178), `@@index([divisionId])` at [`#L185`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L185)): backed by SQL foreign key `Bootcamp_divisionId_fkey` with `ON DELETE RESTRICT ON UPDATE CASCADE` ([`migration.sql#L413`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/migrations/20261118192713_migration_v1/migration.sql#L413)).
- **`UserRoleAssignment.scopeId`** ([`schema.prisma#L133`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L133), `@@index([scopeId])` at [`#L139`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/schema.prisma#L139)): stores `divisionId` when `scopeType = DIVISION`. Because `scopeId` is polymorphic (`divisionId` or `bootcampId`), there is **no database-level foreign key constraint** on `UserRoleAssignment.scopeId` ([`migration.sql#L58-L66,L410`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/migrations/20261118192713_migration_v1/migration.sql#L58-L66)). Deleting or replacing a `Division` row with a new `id` would silently orphan `DIVISION_ADMIN` / `DIVISION_MEMBER` assignments unless explicitly updated.

### 2.2 Migrations (`backend/prisma/migrations/`)

- [`20261118192713_migration_v1/migration.sql`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/migrations/20261118192713_migration_v1/migration.sql#L69-L78): creates the `"Division"` table, unique index `"Division_name_key"` ([`#L332`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/migrations/20261118192713_migration_v1/migration.sql#L332)), unique index `"Division_slug_key"` ([`#L335`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/migrations/20261118192713_migration_v1/migration.sql#L335)), and `Bootcamp_divisionId_fkey` ([`#L413`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/migrations/20261118192713_migration_v1/migration.sql#L413)).
- [`20261205172230_add_division_member_role/migration.sql`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/migrations/20261205172230_add_division_member_role/migration.sql#L1-L2): only alters `enum Role` to add `'DIVISION_MEMBER'`.
- **Finding:** No migration contains hardcoded division names or seed `INSERT` statements.

### 2.3 Seed Configuration & Current `seedDivisions` Behavior

- [`backend/package.json`](file:///c:/web_dev_files/Bootcamp-management-system/backend/package.json#L9-L15) defines both `"seed": "node prisma/seed.js"` (`#L9`) and `"prisma": { "seed": "node prisma/seed.js" }` (`#L13-L15`).
- [`backend/prisma/seed.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L83-L132) seeds divisions in `seedDivisions()`:

| Current `key` | Current `name` | Current `slug` | Line(s) |
|---|---|---|---|
| `"cybersecurity"` | `"Cybersecurity Division"` | `"cybersecurity"` | [`seed.js#L85-L91`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L85-L91) |
| `"development"` | `"Development Division"` | `"development"` | [`seed.js#L92-L98`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L92-L98) |
| `"competitive-programming"` | `"Competitive Programming Division"` | `"competitive-programming"` | [`seed.js#L99-L105`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L99-L105) |
| `"applied-ai"` | `"Applied AI Division"` | `"applied-ai"` | [`seed.js#L106-L112`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L106-L112) |

Each item computes a deterministic UUID from `def.key` (`deterministicUuid(\`division:\${def.key}\`)`, [`seed.js#L117`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L117)) and executes:
```js
prisma.division.upsert({
  where: { slug: def.slug },
  update: { name: def.name, description: def.description, isArchived: false },
  create: { id, name: def.name, slug: def.slug, description: def.description, isArchived: false },
})
```
([`seed.js#L118-L128`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L118-L128)).

Downstream references to `divisions[...]` inside `seed.js`:
- `seedUsers()` ([`seed.js#L162,L174,L186,L198`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L162-L198)): assigns `DIVISION_ADMIN` scope using `divisions["development"].id`, `divisions["cybersecurity"].id`, `divisions["competitive-programming"].id`, and `divisions["applied-ai"].id`.
- `seedBootcamps()` ([`seed.js#L438,L456,L474,L492,L510,L528,L546`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L438-L546)): links bootcamps to `divisions["cybersecurity"].id`, `divisions["applied-ai"].id`, `divisions["development"].id`, and `divisions["competitive-programming"].id`.
- `seedCompletedCohortAndInduction()` ([`seed.js#L1846`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L1846)): links `dev-2025` inducted `DIVISION`-scoped role assignment to `divisions["development"].id`.
- Secondary descriptive strings in `seed.js` (bootcamp titles & user labels, not `Division.name` itself):
  - `ai-admin` `fullName: "Bethlehem Tilahun (AI Head)"` ([`#L192`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L192)), `department: "Artificial Intelligence & Data Science"` ([`#L194`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L194))
  - `ai-inst` `fullName: "Mikias Tesfaye (Applied AI Lead)"` ([`#L241`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L241)), `department: "Artificial Intelligence & Data Science"` ([`#L243`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L243))
  - `cyber-2026` `title: "Cybersecurity & Defense Bootcamp 2026"` ([`#L439`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L439))
  - `ai-2026` `title: "Applied AI & LLM Engineering Bootcamp 2026"` ([`#L457`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L457))

### 2.4 Existing DB State & Safe Replacement Mechanics

- **Environment & Reachability Check (read-only):**
  - `backend/.env` exists (root `.env` does not) and defines `DATABASE_URL="postgresql://postgres:***@localhost:5432/csec_bms_db?schema=public"` (comment: `# Local Docker PostgreSQL container (csec-bms-postgres)`).
  - A read-only TCP check to `127.0.0.1:5432` returned `TCP_5432_REACHABLE=False` (note: sandboxed execution blocks network/loopback or the Docker container is stopped, so live PostgreSQL rows could not be queried directly).
- **What happens if PostgreSQL already has old division rows when `seed` runs:**
  1. **Rows with unchanged slugs (`cybersecurity`, `development`, `competitive-programming`):** Because `seedDivisions()` keys `upsert` on `where: { slug: def.slug }` ([`seed.js#L119`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L119)), updating `name` from `"Cybersecurity Division"` → `"Cybersecurity"`, `"Development Division"` → `"Development"`, and `"Competitive Programming Division"` → `"Competitive Programming"` updates the existing rows **in-place** and **preserves their `Division.id` UUIDs**, keeping all existing `Bootcamp.divisionId` and `UserRoleAssignment.scopeId` references intact.
  2. **Slug change hazard (`"applied-ai"` → `"data-science"`):** If `seed.js` changes `key`/`slug` from `"applied-ai"` to `"data-science"` and runs `upsert({ where: { slug: "data-science" } })` without migrating the existing `"applied-ai"` row first:
     - Prisma creates a **5th** `Division` row with a **new** UUID (`deterministicUuid("division:data-science")`), leaving `"Applied AI Division"` active in `Division`.
     - Any non-seeded `Bootcamp` rows and any `UserRoleAssignment` rows (`scopeType = 'DIVISION'`) referencing the old `applied-ai` UUID remain bound to the old row. Even for seeded `ai-admin`, `ensureRoleAssignment()` ([`seed.js#L33-L55`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L33-L55)) only creates missing assignments and does **not** remove the stale `DIVISION_ADMIN` assignment pointing to the old `applied-ai` `Division.id`.
  3. **`Division_name_key` collision hazard:** If an existing DB already contains a manually created division with the target `name` (e.g., `"Cybersecurity"` or `"Data Science"`) under a different slug (e.g., `"cybersecurity-defense"`), `upsert({ where: { slug } })` will throw a Prisma `P2002` unique constraint error on `"Division_name_key"` ([`migration.sql#L332`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/migrations/20261118192713_migration_v1/migration.sql#L332)).
  4. **Foreign key `ON DELETE RESTRICT` hazard:** `Bootcamp_divisionId_fkey` ([`migration.sql#L413`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/migrations/20261118192713_migration_v1/migration.sql#L413)) blocks deleting any old `Division` row while bootcamps reference it.
  5. **Safe replacement options:**
     - **Option A — In-place update preserving `Division.id` (recommended for non-destructive / populated DBs):** Before or inside `seedDivisions()`, match existing divisions by either target slug or legacy slug/names (e.g., `slug: { in: ["data-science", "applied-ai"] }` or `name: { in: ["Data Science", "Applied AI Division", "Applied AI & Data Science"] }`) and run `prisma.division.update({ where: { id: existing.id }, data: { name, slug, description, isArchived: false } })`. Because `id` never changes, every `Bootcamp` and `UserRoleAssignment` automatically stays valid.
     - **Option B — Full reset (`node prisma/seed.js --reset`, [`seed.js#L57-L79,L2167-L2174`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L57-L79)):** Deletes all tables in dependency order and re-seeds cleanly. Safe for local dev/demo databases, destructive for user-created data.

---

## 3. Backend Code & Tests (`backend/src/`, `backend/tests/`, `backend/scripts/`)

### 3.1 Divisions Module (`backend/src/modules/divisions/`)

- [`division.service.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/divisions/division.service.js#L1-L70): pure Prisma CRUD (`createDivision`, `getDivisions`, `getDivisionById`, `updateDivision`, `deleteDivision` soft-archive). Auto-generates slugs in `createDivision` via `payload.name.toLowerCase().replace(/\s+/g, "-")` ([`#L18`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/divisions/division.service.js#L18)). No hardcoded division names or slugs.
- [`division.route.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/divisions/division.route.js#L12-L28): all endpoints (`GET /api/divisions`, `GET /api/divisions/:id`, etc.) are protected by `authGuard` (`#L14,L15`). There is no public unauthenticated divisions endpoint.
- [`division.validator.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/divisions/division.validator.js#L14-L33): `validateUpdateDivision` only permits updating `name` and `description` (`allowedFields = ["name", "description"]` at `#L15`), not `slug`.

### 3.2 Other Backend Modules, Scripts & Tests

- **Backend `src/` modules:** Searching `backend/src/` confirmed **zero** hardcoded division names, old slugs, or division-name lookup maps.
- **`backend/scripts/smoke-test.js`:** Line [`#L53`](file:///c:/web_dev_files/Bootcamp-management-system/backend/scripts/smoke-test.js#L53) passes `department: "Software Engineering"` on test user registration (academic department field, not a Division).
- **`backend/tests/`:**
  - [`backend/tests/auth.register.test.js#L16`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/auth.register.test.js#L16): uses `department: "Software Engineering"` (user academic department, not a Division).
  - [`backend/tests/user.sanitize.test.js#L39,L57`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/user.sanitize.test.js#L39-L57): mock object already uses `name: "Development"`.
  - [`backend/tests/bootcamp.service.test.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/bootcamp.service.test.js), [`scope.guard.test.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/scope.guard.test.js), [`scope.visibility.test.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/scope.visibility.test.js), and [`user.roles.test.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/tests/user.roles.test.js) only use synthetic IDs (`"div-cyber"`, `"div-dev"`, `"div-1"`) and do not assert division display names or slugs.

---

## 4. Landing Page & Frontend (`frontend/src/`)

### 4.1 Landing Page (`frontend/src/pages/LandingPage.tsx`)

- **Data source:** `LandingPage.tsx` does **not** fetch divisions from the backend API. It defines a static local `tracks` array at [`LandingPage.tsx#L27-L60`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/LandingPage.tsx#L27-L60) and maps over it in the `#tracks` section ([`#L214-L266`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/LandingPage.tsx#L214-L266)).
- **Hardcoded track titles vs canonical `README.md` names:**
  - [`LandingPage.tsx#L29`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/LandingPage.tsx#L29): `title: 'Competitive Programming'` → matches `README.md`.
  - [`LandingPage.tsx#L37`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/LandingPage.tsx#L37): `title: 'Cybersecurity & Defense'` → **stale** (target: `'Cybersecurity'`).
  - [`LandingPage.tsx#L45`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/LandingPage.tsx#L45): `title: 'Software Engineering & Web'` → **stale** (target: `'Development'`).
  - [`LandingPage.tsx#L53`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/LandingPage.tsx#L53): `title: 'Applied AI & Data Science'` → **stale** (target: `'Data Science'`).
- **Icons/colors/skills:** Stored inline on each object in `tracks` (`icon`, `color`, `description`, `skills` at [`#L28-L59`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/LandingPage.tsx#L28-L59)) and rendered with `key={track.title}` ([`#L234`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/LandingPage.tsx#L234)). There is no external lookup map keyed by division name or slug.

### 4.2 Other Frontend Pages, Services, Types & Tests

All authenticated pages read `division.name` / `division.slug` dynamically from `/api/divisions` (`divisionsService`, [`frontend/src/services/divisions.service.ts#L4-L30`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/services/divisions.service.ts#L4-L30)) or nested `bootcamp.division` (`Division` interface at [`frontend/src/types/bootcamp.ts#L6-L14`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/types/bootcamp.ts#L6-L14)):

- **Old placeholder examples in [`frontend/src/pages/admin/AdminDivisions.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDivisions.tsx):**
  - [`#L289`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDivisions.tsx#L289): Division Name input placeholder is `"e.g. Cybersecurity & Defense"` (update to `"e.g. Cybersecurity"`).
  - [`#L298`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDivisions.tsx#L298): Slug input placeholder is `"cybersecurity-defense"` (update to `"cybersecurity"`).
  - [`#L199`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDivisions.tsx#L199): EmptyState description already uses canonical examples (`e.g. Competitive Programming, Development`).
- **Other UI placeholders (non-division entities, optional to keep or align):**
  - [`AdminBootcamps.tsx#L443`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminBootcamps.tsx#L443): `"e.g. Competitive Programming Winter 2026"` (bootcamp title example).
  - [`AdminReports.tsx#L241`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminReports.tsx#L241): `"e.g. Competitive Programming Winter 2026 Induction Audit"` (report title example).
  - [`InstructorGroups.tsx#L245`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/instructor/InstructorGroups.tsx#L245): `"e.g. Cyber Squad Alpha / Team Dev-01"` (group name example).
- **Frontend tests:** [`frontend/src/tests/scope.test.ts#L356-L357`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/tests/scope.test.ts#L356-L357) already uses `{ id: 'div-cyber', name: 'Cybersecurity', slug: 'cybersecurity' }` and `{ id: 'div-web', name: 'Development', slug: 'development' }`. No frontend tests assert `LandingPage` track titles.

---

## 5. Documentation (`docs/` and Root Markdown Files)

| File | Line(s) | Current Text / Occurrence | Notes |
|---|---|---|---|
| [`POSTMAN_TEST_CASES.md`](file:///c:/web_dev_files/Bootcamp-management-system/POSTMAN_TEST_CASES.md#L366-L369) | `366–369` | `"Cybersecurity Division"`, `"Development Division"`, `"Competitive Programming Division"`, `"Applied AI Division"` (`"applied-ai"`) | Expected `GET /api/divisions` JSON response; update to match `seed.js`. |
| [`backend/prisma/demo.credentials.md`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/demo.credentials.md#L4-L11) | `4–7, 11, 25–26` | `"Development Division Head"`, `"Applied AI Head"`, `"Applied AI Lead"`, `"Cybersecurity & Defense Bootcamp 2026"`, `"Applied AI & LLM Engineering Bootcamp 2026"` | Update `"Applied AI Head"` (and optionally bootcamp titles if `seed.js` bootcamp titles change). |
| [`HANDOFF.md`](file:///c:/web_dev_files/Bootcamp-management-system/HANDOFF.md#L11) | `11, 128–131, 146` | `"Competitive Programming, Cybersecurity & Defense, Software Engineering, Applied AI"`, `"Applied AI Division Head"`, `"Cybersecurity & Defense Bootcamp 2026"` | Active handoff doc; update division list at `#L11` and table label at `#L131`. |
| [`docs/handoff.md`](file:///c:/web_dev_files/Bootcamp-management-system/docs/handoff.md#L11) | `11, 127–130, 145` | Same older handoff snapshot (`2026-11-28`) | Update or leave as historical snapshot depending on repo preference. |
| [`GLOSSARY.md`](file:///c:/web_dev_files/Bootcamp-management-system/GLOSSARY.md#L46) | `46` | `(e.g. Development, Cybersecurity)` | Already matches canonical names. |
| [`SRS.md`](file:///c:/web_dev_files/Bootcamp-management-system/SRS.md#L19) | `19` | `Data Science`, `Development`, `CPD`, `Cybersecurity` | Uses canonical `Data Science`, `Development`, `Cybersecurity` (`CPD` abbreviation for Competitive Programming). |

---

## 6. Actionable Replacement Plan & Edge Cases

### 6.1 Files to Update

1. **[`backend/prisma/seed.js`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/seed.js#L83-L132)**
   - Update `divisionDefs` `name` (and decide on `slug` for Data Science):
     - `cybersecurity`: `name: "Cybersecurity"`, `slug: "cybersecurity"`
     - `development`: `name: "Development"`, `slug: "development"`
     - `competitive-programming`: `name: "Competitive Programming"`, `slug: "competitive-programming"`
     - `data-science` (or keep key `"applied-ai"`): `name: "Data Science"`, `slug: "data-science"` (or `"applied-ai"` if slug stability is preferred; see Edge Cases below).
   - Update `seedDivisions()` to handle existing rows safely (look up by new slug **or** legacy slug/name and update in-place preserving `Division.id`, rather than creating a 5th row).
   - Update `divisions[...]` map keys in `seedUsers()` (`#L198`) and `seedBootcamps()` (`#L456,L510`) if the internal `key` changes from `"applied-ai"` to `"data-science"`.
   - Optionally harmonize demo labels in `seedUsers()` (`#L192,L241`) and `seedBootcamps()` (`#L439,L457`) if desired.

2. **[`frontend/src/pages/LandingPage.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/LandingPage.tsx#L27-L60)**
   - Update the `tracks` titles:
     - Line 29: `'Competitive Programming'` *(keep)*
     - Line 37: `'Cybersecurity & Defense'` → `'Cybersecurity'`
     - Line 45: `'Software Engineering & Web'` → `'Development'`
     - Line 53: `'Applied AI & Data Science'` → `'Data Science'`
   - Optionally update track `description` / `skills` to stay concise and aligned with [`README.md#L23-L26`](file:///c:/web_dev_files/Bootcamp-management-system/README.md#L23-L26) (note: `LandingPage` descriptions/skills are slightly richer than `README.md` bullets; keeping or aligning them does not break any logic).

3. **[`frontend/src/pages/admin/AdminDivisions.tsx`](file:///c:/web_dev_files/Bootcamp-management-system/frontend/src/pages/admin/AdminDivisions.tsx#L289-L298)**
   - Line 289: `placeholder="e.g. Cybersecurity & Defense"` → `placeholder="e.g. Cybersecurity"`
   - Line 298: `placeholder="cybersecurity-defense"` → `placeholder="cybersecurity"`

4. **Documentation**
   - [`POSTMAN_TEST_CASES.md#L366-L369`](file:///c:/web_dev_files/Bootcamp-management-system/POSTMAN_TEST_CASES.md#L366-L369): update sample `GET /api/divisions` names (and slug if `applied-ai` changes to `data-science`).
   - [`HANDOFF.md#L11,L131`](file:///c:/web_dev_files/Bootcamp-management-system/HANDOFF.md#L11) (and optionally [`docs/handoff.md`](file:///c:/web_dev_files/Bootcamp-management-system/docs/handoff.md#L11)): update division names list and `ai.admin` role description.
   - [`backend/prisma/demo.credentials.md#L7,L11`](file:///c:/web_dev_files/Bootcamp-management-system/backend/prisma/demo.credentials.md#L7): update `"Applied AI Head"` / `"Applied AI Lead"` if desired.

### 6.2 Key Edge Cases & Risks

1. **Slug Rename vs. Existing Database Rows (`applied-ai` → `data-science`):**
   - Because `Division.id` is referenced by `Bootcamp.divisionId` (`ON DELETE RESTRICT`) and `UserRoleAssignment.scopeId` (`scopeType = 'DIVISION'`, no SQL FK), changing `slug` in `seed.js` with a plain `upsert({ where: { slug: "data-science" } })` on an un-reset DB will insert a duplicate 5th division and leave old bootcamps/role assignments pointing to `"Applied AI Division"`.
   - **Mitigation:** In `seedDivisions()`, query `findFirst({ where: { OR: [{ slug: def.slug }, ...(def.legacySlugs || []).map((s) => ({ slug: s })), ...(def.legacyNames || []).map((n) => ({ name: n }))] } })` and run `prisma.division.update({ where: { id: existing.id }, ... })` to update `name`, `slug`, and `description` **in-place** while preserving `id`. Alternatively, run `node prisma/seed.js --reset` in local dev environments.
2. **Manually Renamed or Created Divisions (`Division_name_key` collision):**
   - If a dev/staging DB already has a division named `"Cybersecurity"` or `"Data Science"` created via `AdminDivisions.tsx` under a different slug (e.g. `"cybersecurity-defense"`), an `upsert` keyed only on `slug` will fail with Prisma `P2002` on `Division_name_key`. Checking `legacyNames` as part of the in-place lookup avoids this collision.
3. **Validator Limitation on Runtime Slug Edits:**
   - [`division.validator.js#L15`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/divisions/division.validator.js#L15) blocks updating `slug` via `PUT /api/divisions/:id`, so an admin cannot rename `applied-ai` → `data-science` slug from the UI—it must be done via Prisma seed/script or SQL.
4. **No Frontend API Coupling on Landing Page:**
   - `GET /api/divisions` requires `authGuard` ([`division.route.js#L14`](file:///c:/web_dev_files/Bootcamp-management-system/backend/src/modules/divisions/division.route.js#L14)), so `LandingPage.tsx` must continue using its static `tracks` array unless a public endpoint is intentionally added.
5. **Verification After Applying Changes:**
   - Run `npm test --prefix backend`, `npm test --prefix frontend`, `npm run lint --prefix frontend`, and `npm run build --prefix frontend`.
   - Against live PostgreSQL: run `npm run seed --prefix backend` (or `node prisma/seed.js --reset`) and verify `GET /api/divisions` returns exactly the 4 canonical names with zero duplicate/legacy rows.
