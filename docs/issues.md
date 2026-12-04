# Issues list found while testing the functionality manually

## issues per role where each issue needs a feaseability plan where the mentioned files, codes, and related materials are checked.

## all roles

note: to design dashboards that minimal, modern, and user friendly. use the inspiration screenshot inside the docs/image named "ui ux inspiration". it has elements that are worth copying.

- "Global system administration, cohort lifecycle governance, and division oversight" (and similar `PageHeader` subtitles) is small text where it should be the dashboard's purpose explanation; it should be modified or removed entirely.
- the Card design UIs are very very bad. needs a complete card redesign.

### division admin

- needs a RBAC check since this role has CRUD abilities on other divisions which shouldn't be.
- It should only see bootcamps of it's own division but it is currently seeing other divisions bootcamps which is another RBAC issue. both inside the bootcamps page and also the filter bar in the enrollments page
- how is a guest student admitted to a bootcamp when they send a request if the admin can't see any thing to approve. there is no accept or decline option in the enrollment phase that changes the role of the guest to student of that specific bootcamp.(urgent and important fix)
