# Issues list found while testing the functionality manually

## issues per role where each issue needs a feaseability plan where the mentioned files, codes, and related materials are checked.

## all roles

---

notes:
-> to design dashboards that minimal, modern, and user friendly. use the livery/udemy folder for reference. don't use the main color accents but use their sidebars,navbars, buttons, and many more details it contains about udemy.
-> any fix recommendation should be read, and if they are the best option, should be applied but if there is a simpler, better, and more efficient solution propose that and I will read and approve or modify it before you implement it.

---

- The design for divisions is not good. I will find inspirations to recreate.
- The sessions of a bootcamp that is not active shouldn't be visible. example:- Fullstack web dev bootcamp 2025 is completed but the sessions can still be visible. fix:- hide an archieved or completed bootcamps sessions.
  -Admin roles: induction sends a 200 when accepting or rejecting a student but the student doesn't disappear from the induction list. fix: remove the specific students row from the induction pages list.
- After a bootcamp is completed, all roles associated to it(specially instructors assigned to that bootcamp) must be cascadedly removed from their roles.
- inside a bootcamps page, change the name from 'bootcamps lifecycle' to "bootcamps" only for the header or a better alternative you suggest. also the description of a bootcamp overflows if it's long. fix: wrap it in it's given section.

### division admin

- Division admin should be able to create sessions too while also approving it for instructors as a backup incase instructors are not available to create the session.
- division admin can change role to a guest and register to a bootcamp in their own division. fix: don't really do anything but if u think this causes an issue, tell me.

### student

- After an application for a bootcamp is sent,if the written motivation text is long,overflows the application card inside my application page. fix: wrap the text inside it's dedicated area.
- same as above for "Session Delivery & Curriculum" inside instructor role pages.
- Induction Progress & Analytics looks like a hardcoded page. fix: if it is, change it to dynamic page where it uses the weights student scored.
- student should only see the group he is assigned too. fix: add a hidden filter for students when fetching their group data.
