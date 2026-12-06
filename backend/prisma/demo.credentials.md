| Role | Email | Password | Role Scope & Test Purpose |
| --- | --- | --- | --- |
| Super Admin | `tinsae.melkamu.tk@gmail.com` | `Admin123!` | Global portal, full analytics, audit logs |
| Division Admin | `dev.admin@csec.astu.edu.et` | `Admin123!` | Development Division Head |
| Division Admin | `cyber.admin@csec.astu.edu.et` | `Admin123!` | Cybersecurity Head (reviews session proposals) |
| Division Admin | `cp.admin@csec.astu.edu.et` | `Admin123!` | Competitive Programming Head |
| Division Admin | `ai.admin@csec.astu.edu.et` | `Admin123!` | Data Science Head |
| Instructor | `cyber.instructor@csec.astu.edu.et` | `Password123!` | Cybersecurity Lead (live PIN `749201`, grades labs) |
| Instructor | `instructor@csec.astu.edu.et` | `Password123!` | Web Development Lead |
| Instructor | `cp.instructor@csec.astu.edu.et` | `Password123!` | Competitive Programming Coach |
| Instructor | `ai.instructor@csec.astu.edu.et` | `Password123!` | Data Science Lead (live PIN `518304`, grades labs) |
| Student | `student@csec.astu.edu.et` | `Password123!` | Abebe Bikila (Cyber & Web active, Alpha Leader, 2025 Inducted; can test PIN `749201`) |
| Student | `selam.student@csec.astu.edu.et` | `Password123!` | Selamawit Tadesse (top rank, 2025 Inducted, active in Cyber & AI) |
| Student | `kidus.student@csec.astu.edu.et` | `Password123!` | Kidus Yohannes (Cyber RedTeam Phoenix Leader & AI student) |
| Student | `meron.student@csec.astu.edu.et` | `Password123!` | Meron Hailu (Cyber student; `RETURNED` v1 + `SUBMITTED` v2 resubmission demo) |
| Student | `hana.student@csec.astu.edu.et` | `Password123!` | Hana Girma (AI Neural Navigators Leader) |
| Student | `solomon.student@csec.astu.edu.et` | `Password123!` | Solomon Bekele (AI student) |
| Student | `bereket.student@csec.astu.edu.et` | `Password123!` | Bereket Tsegaye (`DROPPED` in Cyber 2026; `APPLICANT` in CP 2026) |
| Student | `yared.student@csec.astu.edu.et` | `Password123!` | Yared Alemu (`NOT_INDUCTED` 2025 demo record with matching signal scores) |
| Guest | `applicant@csec.astu.edu.et` | `Password123!` | Chaltu Desta (`APPLICANT` pending in Web & CP 2026) |
| Guest | `rejected.applicant@csec.astu.edu.et` | `Password123!` | Dawit Mengistu (`APPLICANT_REJECTED` demo in Web & CP 2026) |
| Guest | `new.guest@csec.astu.edu.et` | `Password123!` | Helen Berhanu (fresh guest without applications) |

### Live Attendance PIN Demos
- **Cybersecurity & Defense Bootcamp 2026** — Session 2: PIN `749201` (log in as `student@csec.astu.edu.et` to test check-in)
- **Applied AI & LLM Engineering Bootcamp 2026** — Session 2: PIN `518304` (log in as `hana.student@csec.astu.edu.et` to test check-in)

### Seed Commands
- Idempotent upsert: `npm run seed`
- Wipe & re-seed from scratch: `node prisma/seed.js --reset`
