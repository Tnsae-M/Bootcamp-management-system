# Issues list found while testing the functionality manually

## issues per role where each issue needs a feaseability plan where the mentioned files, codes, and related materials are checked.

## all roles

note: to design dashboards that minimal, modern, and user friendly. use the inspiration screenshot inside the docs/image named "ui ux inspiration". it has elements that are worth copying.

- is there a navbar component in the rendered page? since the items of the navbar has no outer wrapper containing all the items that should be in the navbar.
- the 4 cards that indicate the overviews for the user should be minimal. no description of what the card is about needed. only the card name, the number, and the icon are enough
- UI error fetched from chrome console: "React does not recognize the `asChild` prop on a DOM element. If you intentionally want it to appear in the DOM as a custom attribute, spell it as lowercase `aschild` instead. If you accidentally passed it from a parent component, remove it from the DOM element."
- the toast sent by the frontend doesn't have a timer to remove itself. remove the "x" button on the toast and instead add a means of automatically fading the toast if possible. if not possible, suggest alternative solutions.
- "Global system administration, cohort lifecycle governance, and division oversight" line is touching the bottom border of the navbar. it's also small text where it should be the dashboards purpose explanation. it should be modified or removed entirely.
- the Card design UIs are very very bad. needs a complete card redesign.
- the following errors always occur for reasons I don't understand:"
    :5000/api/auth/me:1  Failed to load resource: the server responded with a status of 401 (Unauthorized)
:5000/api/auth/refresh:1  Failed to load resource: the server responded with a status of 401 (Unauthorized)
:5000/api/auth/login:1  Failed to load resource: the server responded with a status of 401 (Unauthorized)"

### guest

- adding a edit profile funtionality where guest can edit his name, telegram handler, email,... not only the password. so, consider removing the password change card entirely and add an edit icons for items where each item can be edited individually.

### student

- UI/UX design issue: how is it that a bootcamp card has 2 buttons that are not really what are needed on the cards? the cards have "view sessions" and "track progress" buttons which are not needed for the student since  
- in the student dashboard, what's the use of attendance quick check-in? the attendance per session, so to which session is that cards input filled sending to? remove it entirely from the dashboard since attendance must be per session, so the attendance checkin should be inside a session of a bootcamp.
- No direct smooth linking between bootcamps and sessions. currently both are like 2 islands
- what's the use of the attendance pin verification shortcut if it can't filter which session the attendance is for? either add a filter for the active sessions or remove the shortcut card entirely.


### super admin

- Role assignment returns success toast but when the role changed users role is rechecked, they are still not changed. also regarding the role change specification itself, what is the adr saying? how is it gonna resolve how to assign auser role for a specific bootcamp only?
- what's the use of division and bootcamp cards if superadmin can't use them?

### instructor

- The instructor can see every session of all bootcamps but they can only access their own assigned ones. so, why show the sessions, attendances, tasks,... they can't update? also their is a filter to patch this issue but why is there no filter for the sessions and tasks too?
- 