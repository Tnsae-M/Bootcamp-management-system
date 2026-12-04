# Issues list found while testing the functionality manually

## issues per role where each issue needs a feaseability plan where the mentioned files, codes, and related materials are checked.

## all roles

---

notes:
-> to design dashboards that minimal, modern, and user friendly. use the livery/udemy folder for reference. don't use the main color accents but use their sidebars,navbars, buttons, and many more details it contains about udemy.
-> any fix recommendation should be read, and if they are the best option, should be applied but if there is a simpler, better, and more efficient solution propose that and I will read and approve or modify it before you implement it.

---

- I don't see the need for the breadcrumbs. there is no back button to return user to a previous page.
- "Global system administration, cohort lifecycle governance, and division oversight" (and similar `PageHeader` subtitles) is small text where it should be the dashboard's purpose explanation; it should be modified or removed entirely.
- the Card design UIs are very very bad. needs a complete card redesign.
- more from the above issue(guest student admission mechanism), the admit and reject buttons should display for guests that are not yet admitted to a bootcamp(status=applicant as context.md specifies). any user with different status shouldn't have those buttons pop on their enrollment card/list item. any request(admit as enrolled student or reject applicant or ...) all return " instead of a divisions list big card in the division admin dashboard, have a card or table that contains any user that applied to a bootcamp inside the division." error.
- the admit and reject buttons on each enrollment route to the same modal for accepting and rejecting a student. that modal should be removed and the buttons should directly perform the admission or rejection.
- how is a guest student admitted to a bootcamp when they send a request if the admin can't see any thing to approve. there is no accept or decline option in the enrollment phase that changes the role of the guest to student of that specific bootcamp.(urgent and important fix)

### division admin

- needs a RBAC check since this role has CRUD abilities on other divisions which shouldn't be.
- It should only see bootcamps of it's own division but it is currently seeing other divisions bootcamps which is another RBAC issue. both inside the bootcamps page and also the filter bar in the enrollments page
- sends a failed audit log request when they really shouldn't send it as long as they are not super admins with access to audit logs. the audit log shouldn't be visible on the sidebar too.
- the csec astu divisions card section in the dashboard is not necessary for a single division leader. instead of a divisions list big card in the division admin dashboard, have a card or table that contains any user that applied to a bootcamp inside the division.
- RBAC issues are very repetitive in division pages. now, the sidebar shouldn't contain 'divisions', the 'new division' button shouldn't be visible if the role of user is any role except super admin.
- also in the 4 main cards, total users should be in this case for the divisions total number of users, not the whole clubs(csec-astu).
- There is no UI that guides the division admin to approve or reject a session request sent by an instructor. possible fix: create or use existing sessions page where the list of sessions to approve or reject are listed along with the relevant data(instructor name, session name,...) along with the approve and reject button with the real functionality, not routing to the same modal as student approval.
- there is no way for division admin to access the inside of his divisions bootcamps(attendance, sessions,...). possible fix: clone the sessions page instructor or students are using and modify it accordingly so that the division admin can perform his activities like session approval.
- there is no gateway or route to access 'Induction Review & Override' to check leaderboards of completed bootcamps and other datas.

### instructor

- the icon for the sessions card in the dashboard is wrong. it's currently a folder. should be a page or some better related icon.
- creating a session with a past date shows an error that is not user friendly in a toast. fix: convert the toasts text to a user friendly error text.
- session creation using 'http://localhost:5000/api/sessions/propose' outputs the above non-user friendly error.
- the attendance key generation for a session is stateless. fix: once one pin is created, hide the create pin button for that session only and instead display the pin inplace of the button.
- the 'excused' state of attendance requires a note even when an instructor is writing the note for it.
- when creating a group milestone, a milestoneNumber is required but the form itself doesn't have a field to insert it.
- publishing a resource is not possible. shows a failed to publish resource error.

### student

- The card for a specific bootcamp has a text(open cohort sessions, which should be refined to something like open or an icon representing open) leads to the same sessions and attendance page which uses a filter to distinguish between bootcamp sessions. my recommended solution is that each bootcamp should be a clickable card where onclick should route to a that specific bootcamps page where the session of that bootcamp only are listed there without any filter for all sessions.
- linked from above issue, move the "Induction Signal Allocation" section in the bootcamp card to the next routed page where it leads too and remove it to simplify the bootcamp card.
- insides the group page, the team members cards should have a show icon where onclick or when card of student itself is clicked, it shoulds public info of that team member like their email and telegram username to contact them.
- remove the moving circle icon next to the aggregate index in the progress page.
- archieved and completed bootcamps should be hidden for students since they don't need it.
