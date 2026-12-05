# 0018 — `DIVISION_MEMBER` Role in Schema and `GUEST` Role Retention on Admission

Status: accepted

We decided to add `DIVISION_MEMBER` to Prisma `enum Role` (`scopeType: "DIVISION"`) as an earned recognition role without adding a dedicated `/dashboard/member` portal in v1, and to retain a User's global `GUEST` `RoleAssignment` when they are admitted as a `STUDENT` into a Bootcamp (auto-promoting `activeRole` from `GUEST` to `STUDENT` in the frontend state).

## Considered Options

- **Represent `DIVISION_MEMBER` via `STUDENT` at `DIVISION` scope:** Avoids a PostgreSQL enum migration, but diverges from [`GLOSSARY.md`](../../GLOSSARY.md) and [`induction.service.js`](../../backend/src/modules/induction/induction.service.js) and conflates active Bootcamp enrollment with Division-level induction.
- **Delete `GUEST` role on `STUDENT` admission:** Forces a single role per early-stage User, preventing active Students from switching to Guest to browse and apply to other Divisions' open Bootcamps under [ADR-0011](0011-frontend-route-partitioning-by-role.md).

## Consequences

- `schema.prisma` `enum Role` adds `DIVISION_MEMBER` (requiring a Prisma migration), and `induction.service.js` upserts `{ role: "DIVISION_MEMBER", scopeType: "DIVISION", scopeId: bootcamp.divisionId }` on `INDUCTED` decisions; `DIVISION_MEMBER` users continue using `STUDENT`, `INSTRUCTOR`, or `GUEST` portals when holding those assignments.
- Admitting an `APPLICANT` creates `{ role: "STUDENT", scopeType: "BOOTCAMP", scopeId: bootcampId }` while keeping `GUEST` intact; `authSlice.ts` validates `activeRole` against `user.roles` and auto-promotes `GUEST` → `STUDENT` once `STUDENT` is present.
