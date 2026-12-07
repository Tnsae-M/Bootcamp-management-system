# CSEC ASTU: Naming & Content Alignment Spec for the BMS

**Source of truth:** https://csec-community.vercel.app/
**Task for the coding agent:** Update the Bootcamp Management System (BMS) so that all user-facing text, labels, enums, seed data, and documentation use the exact names and terminology below. Do not invent new names. If the BMS uses a term that conflicts with this document, replace it with the term here.

---

## 1. Organization Identity

| Item | Canonical value |
|---|---|
| Short name | **CSEC ASTU** (also written CSEC-ASTU in history text) |
| Descriptor | Computer Science & Engineering Club |
| Full tagline title | CSEC ASTU — Computer Science Club & Member Scoreboard |
| Platform name | CSEC ASTU Community Platform |
| Department | Dept. of Computer Science & Engineering |
| University | Adama Science and Technology University (ASTU) |
| Location | Adama, Ethiopia |
| Founded | 2018 |
| Nature | An independent student organization at ASTU |
| Official email | astu.dev@astu.edu.et |
| Telegram | @CSEC_ASTU (https://t.me/CSEC_ASTU) |
| LinkedIn | csec-astu (https://www.linkedin.com/company/csec-astu) |
| GitHub | https://github.com/CSEC-ASTU |
| Twitter/X handle | @csec_astu |
| Theme color | `#09090B` (near-black) |
| Copyright line | © 2026 CSEC ASTU. An independent student organization at Adama Science and Technology University. |

**Naming rules**
- Always write **CSEC ASTU** (uppercase, space) in UI text. Do not use "CSEC Astu", "Csec", "CSEC-Astu", or "ASTU CSEC".
- Use "guild" and "community" as the club's self-descriptors (e.g. "guild questions", "student engineering community").

---

## 2. Divisions (Official Names)

The site says **"Seven disciplines"** (headline) / **"Six academic divisions plus our Blockchain team"**. The BMS must use these exact division names:

| # | Canonical division name | Site label / category line | Core focus |
|---|---|---|---|
| 1 | **Competitive Programming** | Collegiate Contest Division · ETCPC Host | Dynamic Programming · Graph Algorithms · C++20 · Codeforces |
| 2 | **Development** | Production Systems & Products | Next.js · TypeScript · Go · PostgreSQL · Docker · APIs |
| 3 | **Cyber Security** | Security Research & Labs | CTF Drills · Active Directory · Reverse Engineering |
| 4 | **Data Science & AI** | Applied ML & Pipelines | PyTorch · RAG Pipelines · NLP · Vector Databases |
| 5 | **Blockchain Team** | Distributed Ledgers & Protocols | Solidity · Rust · EVM · Cryptography |
| 6 | **Capacity Building** | Freshman On-Ramp & Mentorship | Beginner Bootcamps · Peer Tutoring · DSA 101 |
| 7 | **Social Media & Media** | Technical Journalism & Broadcast | Sunday Talks · Telegram @CSEC_ASTU · Campus Bulletins |

**Name corrections to look for in the BMS** (replace any variant with the canonical name):
- "CP", "Competitive Programming Team", "Algorithms" → **Competitive Programming**
- "Software Development", "Dev", "Web Dev" → **Development** (the site's short name; "Software Development" appears only in the 2022 history entry)
- "Cybersecurity", "Security", "InfoSec" → **Cyber Security** (two words, as in the division heading)
- "AI", "ML", "Data Science", "AI/ML" → **Data Science & AI**
- "Blockchain", "Web3" → **Blockchain Team**
- "Capacity", "Education", "Training", "Bootcamp Division" → **Capacity Building**
- "Media", "PR", "Social Media" → **Social Media & Media**

**Division descriptions (use verbatim where the BMS shows descriptions)**

- **Competitive Programming**: Algorithmic problem solving and data structures under strict time and memory limits. We train ASTU's collegiate teams for regional and national ETCPC qualifiers through weekly contests and analysis.
- **Development**: Architecting and shipping software for university operations, student platforms, and hackathons. Emphasis on real product cycles, code reviews, API design, and peer mentoring.
- **Cyber Security**: Hands-on offensive and defensive labs: Active Directory attack paths, binary exploitation, network defense, and competitive CTF tournaments.
- **Data Science & AI**: Practical machine learning systems, vector embeddings, retrieval-augmented generation (RAG) architectures, and applied research.
- **Blockchain Team**: Smart contract development, decentralized protocol research, cryptographic consensus mechanisms, and multi-chain architecture.
- **Capacity Building**: Zero-barrier semester bootcamps in Python, C++, and DSA fundamentals, helping students with no prior programming experience transition into active guild builders.
- **Social Media & Media**: Documenting Sunday Tech Talks, recording contest victories, managing open calls, and broadcasting student engineering achievements across campus.

---

## 3. Bootcamp-Relevant Terminology

Bootcamps belong to the **Capacity Building** division. Align the BMS vocabulary as follows:

| Concept | Canonical term |
|---|---|
| Entry-level training | **Beginner Bootcamps** / **Zero-barrier semester bootcamps** |
| Bootcamp subjects | **Python**, **C++**, **DSA fundamentals** (DSA 101) |
| Target audience | Freshmen / students with no prior programming experience |
| Cost | Free bootcamps |
| Teaching model | **Student-Led & Peer Taught**; upper-division builders mentor freshmen |
| Peer help | **Peer Tutoring** |
| Graduation outcome | Transition into **active guild builders** |
| Participants (community) | **Members**, **builders** |
| Mentors | Upper-division builders / peer mentors |
| Leadership | "our leadership" |

**Other recurring vocabulary** (use in labels, empty states, and copy)
- **Member Scoreboard** / **Leaderboard**
- **Member Login** / **Member Sign In** (not "Student Login")
- **Verify Credential** / **Verify** (certificate verification page)
- **Sunday Tech Talk(s)**: weekly, led by rotating divisions
- **Campus Events & Channels**
- **Honorable Alumni**
- **ETCPC**: Ethiopian Collegiate Programming Contest

---

## 4. Platform Features and Their Official Names

From the "Present · Governance" entry, the platform includes:
- **Member accountability scoreboard engine**
- **Double-entry point ledgers** (points system; use "ledger" terminology)
- **Physical whiteboard presence verification** (attendance)
- **Cryptographic certificate issuance** (certificates, verified via the Verify page)

The site's description: *"Official member management, leaderboard, event discovery, and extracurricular achievement platform for the CSEC ASTU computer science club."*

Align BMS naming so these concepts are called:
- Points → recorded in a **point ledger** (double-entry)
- Attendance → **presence verification**
- Certificates → **cryptographic certificates**, verifiable at `/verify`
- Events → **Events** (the site links to **Lu.ma Events** at `/events/explore`)

---

## 5. Site Navigation (match the BMS menu/labels where applicable)

Top nav order: **About · Heritage · Divisions · Events · Alumni · Verify · Contact**

Action buttons: **Verify**, **Lu.ma Events**, **Member Login**

Hero CTAs: **Campus Events & Channels**, **Specialized Divisions**

Site routes: `/verify`, `/login`, `/events/explore`

---

## 6. History and Milestones (for About/Heritage content, if the BMS has it)

| Year | Label | Title |
|---|---|---|
| 2018 | Foundation | Inception of CSEC-ASTU |
| 2020 | Algorithms | Competitive Programming Division Founded |
| 2021 | Tradition | Sunday Tech Talk Tradition Established |
| 2022 | Infrastructure & Defense | Software Development & Cybersecurity Tracks |
| 2023 | National Host | ETCPC Host Campus & AI Division Genesis |
| 2024 | Distributed Ledgers | Blockchain & Web3 Research Group |
| Present | Governance | Institutional Ledger & Scoreboard Platform |

---

## 7. Key Marketing Copy (reuse verbatim if needed)

- **Hero headline:** Where Ethiopia's collegiate builders engineer, compete, and lead.
- **Hero subtext:** The premier student engineering community at Adama Science and Technology University. An active collective operating technical tracks across competitive programming, software systems, cybersecurity defense, and applied machine learning.
- **Divisions heading:** Seven disciplines. One engineering collective.
- **History heading:** Our history and division origins.
- **Events heading:** Never miss an ASTU talk, contest, or registration.
- **Alumni heading:** Where CSEC builders engineer next.
- **Contact heading:** Connect with CSEC ASTU.
- **Highlights:**
  - *ETCPC Host Campus*: ASTU hosts collegiate algorithm competitors from universities across Ethiopia for national qualification.
  - *Specialized Disciplines*: Six academic divisions plus our Blockchain team, spanning algorithms, systems, AI, and distributed ledgers.
  - *Sunday Tech Talks*: Iterative weekly technical discussion posts published by rotating club divisions, exploring systems, security, and algorithms.
  - *Student-Led & Peer Taught*: Upper-division builders mentor freshmen through free bootcamps, real production code reviews, and project showcases.

---

## 8. Instructions for the Coding Agent

1. **Audit first.** Search the whole BMS codebase (UI strings, enums, constants, DB seeds, migrations, API response labels, emails, certificates, README, i18n files) for division names, club name variants, and the vocabulary in Section 3.
2. **Produce a mapping table** (old term → canonical term) before editing, and list every file affected.
3. **Replace user-facing text** with the canonical names above. Keep casing and punctuation exact (e.g. `Data Science & AI`, `Cyber Security`, `CSEC ASTU`).
4. **Enums and DB values:** if division names are stored as enum/string values, add a migration that maps old values to new ones. Prefer stable slugs for code identifiers:
   - `competitive-programming`, `development`, `cyber-security`, `data-science-ai`, `blockchain`, `capacity-building`, `social-media`
   - Display names must still use the canonical names in the table in Section 2.
5. **Branding:** update app title, metadata, headers/footers, emails, certificate templates, and the footer copyright to the values in Section 1.
6. **Don't touch logic unrelated to naming.** Do not change business rules, scoring, or auth flows.
7. **Report back** with a summary of what changed, any ambiguous terms left for the owner to decide, and any DB migration notes.

---

*Extracted from https://csec-community.vercel.app/ on December 7, 2026. Slug names in Section 8 are suggestions, not from the site.*
