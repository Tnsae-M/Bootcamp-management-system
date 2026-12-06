# Issues list found while testing the functionality manually

## issues per role where each issue needs a feaseability plan where the mentioned files, codes, and related materials are checked.

## all roles

---

notes:
-> to design dashboards that minimal, modern, and user friendly. use the livery/udemy folder for reference. don't use the main color accents but use their sidebars,navbars, buttons, and many more details it contains about udemy.
-> any fix recommendation should be read, and if they are the best option, should be applied but if there is a simpler, better, and more efficient solution propose that and I will read and approve or modify it before you implement it.

---

- The sessions of a bootcamp that is not active shouldn't be visible. example:- Fullstack web dev bootcamp 2025 is completed but the sessions can still be visible. fix:- hide an archieved or completed bootcamps sessions.
- Attendance pins for a sessions that already passes shouldn't be allowed. fix: only sessions that are active(underway) should have the pin generation button access while the other sessions that are already complete or upcoming shouldn't have the button open.
  -Admin roles: induction sends a 200 when accepting or rejecting a student but the student doesn't disappear from the induction list. fix: remove the specific students row from the induction pages list.

### super admin

- Updating the role of a user from guest to division admin returns success but there is no changes in the users dashboard of the role related accesses and also no new role is added in roles of that user from the super admin dashboard.

### division admin

- Division admin should be able to create sessions too while also approving it for instructors as a backup incase instructors are not available to create the session.

### instructor

-

### student
