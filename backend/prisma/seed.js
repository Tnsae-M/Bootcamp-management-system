import "dotenv/config";
import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({ log: ["error", "warn"] });

// ─── Helpers ──────────────────────────────────────────────────────────────────

const ONE_MINUTE = 60 * 1000;
const ONE_HOUR = 60 * ONE_MINUTE;
const ONE_DAY = 24 * ONE_HOUR;
const now = new Date();

function deterministicUuid(key) {
  const buf = crypto.createHash("sha256").update(`csec-bms:${key}`).digest();
  buf[6] = (buf[6] & 0x0f) | 0x40; // UUID v4 shape
  buf[8] = (buf[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = buf.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function offsetDate(ms) {
  return new Date(now.getTime() + ms);
}

function dayAt(daysOffset, hour, minute = 0) {
  const d = new Date(now.getTime() + daysOffset * ONE_DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function ensureRoleAssignment(userId, role, scopeType, scopeId = null) {
  const normalizedScopeId = scopeId ?? null;
  const existing = await prisma.userRoleAssignment.findFirst({
    where: {
      userId,
      role,
      scopeType,
      scopeId: normalizedScopeId,
    },
  });

  if (existing) return existing;

  return prisma.userRoleAssignment.create({
    data: {
      id: deterministicUuid(`role:${userId}:${role}:${scopeType}:${normalizedScopeId ?? "global"}`),
      userId,
      role,
      scopeType,
      scopeId: normalizedScopeId,
    },
  });
}

async function resetDatabase() {
  console.log("🧹 --reset flag detected: clearing existing database records...");
  await prisma.auditLog.deleteMany();
  await prisma.notificationPreference.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.resource.deleteMany();
  await prisma.inductionDecision.deleteMany();
  await prisma.sessionFeedback.deleteMany();
  await prisma.peerReview.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.groupMember.deleteMany();
  await prisma.group.deleteMany();
  await prisma.task.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.attendanceCode.deleteMany();
  await prisma.session.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.bootcamp.deleteMany();
  await prisma.division.deleteMany();
  await prisma.userRoleAssignment.deleteMany();
  await prisma.user.deleteMany();
  console.log("✅ Database cleared.\n");
}

// ─── Seed Sections ────────────────────────────────────────────────────────────

async function seedDivisions() {
  const divisionDefs = [
    {
      key: "cybersecurity",
      name: "Cybersecurity",
      slug: "cybersecurity",
      legacySlugs: [],
      legacyNames: ["Cybersecurity Division", "Cybersecurity & Defense"],
      description:
        "Network security, web pentesting, cryptography, reverse engineering, and CTF drills.",
    },
    {
      key: "development",
      name: "Development",
      slug: "development",
      legacySlugs: [],
      legacyNames: ["Development Division", "Software Engineering & Web"],
      description:
        "Modern fullstack stacks, distributed systems, PostgreSQL, Docker, and DevOps.",
    },
    {
      key: "competitive-programming",
      name: "Competitive Programming",
      slug: "competitive-programming",
      legacySlugs: [],
      legacyNames: ["Competitive Programming Division"],
      description:
        "ICPC problem-solving, algorithms, graph theory, and dynamic programming.",
    },
    {
      key: "data-science",
      name: "Data Science",
      slug: "data-science",
      legacySlugs: ["applied-ai"],
      legacyNames: ["Applied AI Division", "Applied AI & Data Science"],
      description:
        "Machine learning foundations, neural networks, data pipelines, and model evaluation.",
    },
  ];

  const divisions = {};
  for (const def of divisionDefs) {
    // Match by target slug/name or legacy slug/name so existing DB rows update in-place without changing Division.id
    const existing = await prisma.division.findFirst({
      where: {
        OR: [
          { slug: def.slug },
          { name: def.name },
          ...def.legacySlugs.map((slug) => ({ slug })),
          ...def.legacyNames.map((name) => ({ name })),
        ],
      },
    });

    if (existing) {
      divisions[def.key] = await prisma.division.update({
        where: { id: existing.id },
        data: {
          name: def.name,
          slug: def.slug,
          description: def.description,
          isArchived: false,
        },
      });
    } else {
      const id = deterministicUuid(`division:${def.key}`);
      divisions[def.key] = await prisma.division.create({
        data: {
          id,
          name: def.name,
          slug: def.slug,
          description: def.description,
          isArchived: false,
        },
      });
    }
  }
  console.log(`✅ Seeded ${Object.keys(divisions).length} Divisions`);
  return divisions;
}

async function seedUsers(divisions) {
  const adminPasswordHash = await bcrypt.hash("Admin123!", 10);
  const userPasswordHash = await bcrypt.hash("Password123!", 10);

  const userDefs = [
    // Super Admin
    {
      key: "super-admin",
      email: "tinsae.melkamu.tk@gmail.com",
      fullName: "Tinsae Melkamu (Head Admin)",
      universityId: "CSEC/001",
      department: "Computer Science and Engineering",
      telegramUsername: "tinsae_admin",
      telegramChatId: "100000001",
      passwordHash: adminPasswordHash,
      roles: [{ role: "SUPER_ADMIN", scopeType: "GLOBAL", scopeId: null }],
      prefs: { inApp: true, telegram: true, emailDigest: "daily" },
    },
    // Division Admins
    {
      key: "dev-admin",
      email: "dev.admin@csec.astu.edu.et",
      fullName: "Kenenisa Bekele (Dev Head)",
      universityId: "CSEC/DIV/001",
      department: "Software Engineering",
      telegramUsername: "kenenisa_dev",
      telegramChatId: "100000002",
      passwordHash: adminPasswordHash,
      roles: [{ role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: divisions["development"].id }],
      prefs: { inApp: true, telegram: true, emailDigest: "daily" },
    },
    {
      key: "cyber-admin",
      email: "cyber.admin@csec.astu.edu.et",
      fullName: "Hirut Lemma (Cyber Head)",
      universityId: "CSEC/DIV/002",
      department: "Cybersecurity & InfoSec",
      telegramUsername: "hirut_sec",
      telegramChatId: "100000003",
      passwordHash: adminPasswordHash,
      roles: [{ role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: divisions["cybersecurity"].id }],
      prefs: { inApp: true, telegram: true, emailDigest: "instant" },
    },
    {
      key: "cp-admin",
      email: "cp.admin@csec.astu.edu.et",
      fullName: "Natnael Tefera (CP Head)",
      universityId: "CSEC/DIV/003",
      department: "Computer Science",
      telegramUsername: "nati_algo",
      telegramChatId: "100000004",
      passwordHash: adminPasswordHash,
      roles: [{ role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: divisions["competitive-programming"].id }],
      prefs: { inApp: true, telegram: false, emailDigest: "weekly" },
    },
    {
      key: "ai-admin",
      email: "ai.admin@csec.astu.edu.et",
      fullName: "Bethlehem Tilahun (AI Head)",
      universityId: "CSEC/DIV/004",
      department: "Artificial Intelligence & Data Science",
      telegramUsername: "beth_ai",
      telegramChatId: "100000005",
      passwordHash: adminPasswordHash,
      roles: [{ role: "DIVISION_ADMIN", scopeType: "DIVISION", scopeId: divisions["data-science"].id }],
      prefs: { inApp: true, telegram: true, emailDigest: "daily" },
    },
    // Instructors (1 per division)
    {
      key: "web-inst",
      email: "instructor@csec.astu.edu.et",
      fullName: "Ermias Assefa (Lead Web Instructor)",
      universityId: "CSEC/INST/001",
      department: "Software Engineering",
      telegramUsername: "ermias_web",
      telegramChatId: "100000006",
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: true, emailDigest: "daily" },
    },
    {
      key: "cyber-inst",
      email: "cyber.instructor@csec.astu.edu.et",
      fullName: "Yonas Kassa (Security Lead)",
      universityId: "CSEC/INST/002",
      department: "Cybersecurity & Networks",
      telegramUsername: "yonas_cyber",
      telegramChatId: "100000007",
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: true, emailDigest: "instant" },
    },
    {
      key: "cp-inst",
      email: "cp.instructor@csec.astu.edu.et",
      fullName: "Blen Getachew (Algorithms Coach)",
      universityId: "CSEC/INST/003",
      department: "Computer Science",
      telegramUsername: "blen_icpc",
      telegramChatId: "100000008",
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: false, emailDigest: "daily" },
    },
    {
      key: "ai-inst",
      email: "ai.instructor@csec.astu.edu.et",
      fullName: "Mikias Tesfaye (Applied AI Lead)",
      universityId: "CSEC/INST/004",
      department: "Artificial Intelligence & Data Science",
      telegramUsername: "mikias_ai",
      telegramChatId: "100000009",
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: true, emailDigest: "instant" },
    },
    // Students
    {
      key: "abebe",
      email: "student@csec.astu.edu.et",
      fullName: "Abebe Bikila",
      universityId: "UGR/1234/16",
      department: "Computer Science and Engineering",
      telegramUsername: "abebe_csec",
      telegramChatId: "200000001",
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: true, emailDigest: "daily" },
    },
    {
      key: "selam",
      email: "selam.student@csec.astu.edu.et",
      fullName: "Selamawit Tadesse",
      universityId: "UGR/2345/16",
      department: "Software Engineering",
      telegramUsername: "selam_t",
      telegramChatId: "200000002",
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: true, emailDigest: "instant" },
    },
    {
      key: "kidus",
      email: "kidus.student@csec.astu.edu.et",
      fullName: "Kidus Yohannes",
      universityId: "UGR/3456/16",
      department: "Computer Science",
      telegramUsername: "kidus_y",
      telegramChatId: "200000003",
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: false, emailDigest: "weekly" },
    },
    {
      key: "meron",
      email: "meron.student@csec.astu.edu.et",
      fullName: "Meron Hailu",
      universityId: "UGR/4567/16",
      department: "Electrical and Computer Engineering",
      telegramUsername: "meron_h",
      telegramChatId: "200000004",
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: true, emailDigest: "daily" },
    },
    {
      key: "yared",
      email: "yared.student@csec.astu.edu.et",
      fullName: "Yared Alemu",
      universityId: "UGR/7890/16",
      department: "Information Technology",
      telegramUsername: "yared_a",
      telegramChatId: null,
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: false, emailDigest: "none" },
    },
    {
      key: "hana",
      email: "hana.student@csec.astu.edu.et",
      fullName: "Hana Girma",
      universityId: "UGR/8123/16",
      department: "Software Engineering",
      telegramUsername: "hana_g",
      telegramChatId: "200000006",
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: true, emailDigest: "daily" },
    },
    {
      key: "bereket",
      email: "bereket.student@csec.astu.edu.et",
      fullName: "Bereket Tsegaye",
      universityId: "UGR/8234/16",
      department: "Computer Science",
      telegramUsername: "bereket_t",
      telegramChatId: null,
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: false, emailDigest: "weekly" },
    },
    {
      key: "solomon",
      email: "solomon.student@csec.astu.edu.et",
      fullName: "Solomon Bekele",
      universityId: "UGR/8345/16",
      department: "Computer Science and Engineering",
      telegramUsername: "solomon_b",
      telegramChatId: "200000008",
      passwordHash: userPasswordHash,
      roles: [],
      prefs: { inApp: true, telegram: true, emailDigest: "daily" },
    },
    // Guests / Applicants
    {
      key: "chaltu",
      email: "applicant@csec.astu.edu.et",
      fullName: "Chaltu Desta",
      universityId: "UGR/5678/16",
      department: "Electrical and Computer Engineering",
      telegramUsername: "chaltu_d",
      telegramChatId: "300000001",
      passwordHash: userPasswordHash,
      roles: [{ role: "GUEST", scopeType: "GLOBAL", scopeId: null }],
      prefs: { inApp: true, telegram: true, emailDigest: "daily" },
    },
    {
      key: "dawit",
      email: "rejected.applicant@csec.astu.edu.et",
      fullName: "Dawit Mengistu",
      universityId: "UGR/6789/16",
      department: "Civil Engineering",
      telegramUsername: null,
      telegramChatId: null,
      passwordHash: userPasswordHash,
      roles: [{ role: "GUEST", scopeType: "GLOBAL", scopeId: null }],
      prefs: { inApp: true, telegram: false, emailDigest: "none" },
    },
    {
      key: "helen",
      email: "new.guest@csec.astu.edu.et",
      fullName: "Helen Berhanu",
      universityId: "UGR/9012/16",
      department: "Computer Science",
      telegramUsername: "helen_b",
      telegramChatId: null,
      passwordHash: userPasswordHash,
      roles: [{ role: "GUEST", scopeType: "GLOBAL", scopeId: null }],
      prefs: { inApp: true, telegram: false, emailDigest: "weekly" },
    },
  ];

  const users = {};
  for (const def of userDefs) {
    const id = deterministicUuid(`user:${def.key}`);
    const user = await prisma.user.upsert({
      where: { email: def.email },
      update: {
        fullName: def.fullName,
        universityId: def.universityId,
        department: def.department,
        telegramUsername: def.telegramUsername,
        telegramChatId: def.telegramChatId,
        passwordHash: def.passwordHash,
        isEmailVerified: true,
      },
      create: {
        id,
        fullName: def.fullName,
        email: def.email,
        passwordHash: def.passwordHash,
        universityId: def.universityId,
        department: def.department,
        telegramUsername: def.telegramUsername,
        telegramChatId: def.telegramChatId,
        isEmailVerified: true,
      },
    });

    for (const r of def.roles) {
      await ensureRoleAssignment(user.id, r.role, r.scopeType, r.scopeId);
    }

    await prisma.notificationPreference.upsert({
      where: { userId: user.id },
      update: { preferences: def.prefs },
      create: {
        id: deterministicUuid(`notif-pref:${def.key}`),
        userId: user.id,
        preferences: def.prefs,
      },
    });

    users[def.key] = user;
  }

  console.log(`✅ Seeded ${Object.keys(users).length} Users + NotificationPreferences`);
  return users;
}

async function seedBootcamps(divisions, users) {
  const bootcampDefs = [
    {
      key: "cyber-2026",
      divisionId: divisions["cybersecurity"].id,
      title: "Cybersecurity & Defense Bootcamp 2026",
      description:
        "Rigorous 10-week technical bootcamp covering Linux internals, network reconnaissance, web app penetration testing, and binary exploitation.",
      status: "ACTIVE",
      applicationOpenAt: offsetDate(-40 * ONE_DAY),
      applicationCloseAt: offsetDate(-25 * ONE_DAY),
      startDate: offsetDate(-21 * ONE_DAY),
      endDate: offsetDate(49 * ONE_DAY),
      maxApplicants: 40,
      attendanceWeight: 20,
      individualTaskWeight: 40,
      groupMilestoneWeight: 30,
      peerReviewWeight: 10,
      instructorKey: "cyber-inst",
    },
    {
      key: "ai-2026",
      divisionId: divisions["data-science"].id,
      title: "Applied AI & LLM Engineering Bootcamp 2026",
      description:
        "Hands-on engineering cohort building transformer pipelines, retrieval-augmented generation systems, and evaluation harnesses.",
      status: "ACTIVE",
      applicationOpenAt: offsetDate(-35 * ONE_DAY),
      applicationCloseAt: offsetDate(-20 * ONE_DAY),
      startDate: offsetDate(-14 * ONE_DAY),
      endDate: offsetDate(56 * ONE_DAY),
      maxApplicants: 35,
      attendanceWeight: 20,
      individualTaskWeight: 35,
      groupMilestoneWeight: 35,
      peerReviewWeight: 10,
      instructorKey: "ai-inst",
    },
    {
      key: "dev-2026",
      divisionId: divisions["development"].id,
      title: "Fullstack Web Development Bootcamp 2026",
      description:
        "Intensive 8-week engineering cohort covering PostgreSQL, Express, React, Redux Toolkit, and production cloud architecture.",
      status: "OPEN",
      applicationOpenAt: offsetDate(-10 * ONE_DAY),
      applicationCloseAt: offsetDate(7 * ONE_DAY),
      startDate: offsetDate(10 * ONE_DAY),
      endDate: offsetDate(66 * ONE_DAY),
      maxApplicants: 50,
      attendanceWeight: 20,
      individualTaskWeight: 40,
      groupMilestoneWeight: 30,
      peerReviewWeight: 10,
      instructorKey: "web-inst",
    },
    {
      key: "cp-2026",
      divisionId: divisions["competitive-programming"].id,
      title: "Competitive Programming Winter Camp 2026",
      description:
        "Fast-paced algorithmic training focusing on graph theory, dynamic programming, and ICPC regional contest problems.",
      status: "SCREENING",
      applicationOpenAt: offsetDate(-18 * ONE_DAY),
      applicationCloseAt: offsetDate(-2 * ONE_DAY),
      startDate: offsetDate(14 * ONE_DAY),
      endDate: offsetDate(42 * ONE_DAY),
      maxApplicants: 30,
      attendanceWeight: 25,
      individualTaskWeight: 50,
      groupMilestoneWeight: 15,
      peerReviewWeight: 10,
      instructorKey: "cp-inst",
    },
    {
      key: "ai-research-draft",
      divisionId: divisions["data-science"].id,
      title: "Computer Vision & Robotics Lab 2026",
      description:
        "Upcoming research-focused cohort on edge inference, multimodal perception, and autonomous robotics.",
      status: "DRAFT",
      applicationOpenAt: offsetDate(20 * ONE_DAY),
      applicationCloseAt: offsetDate(40 * ONE_DAY),
      startDate: offsetDate(50 * ONE_DAY),
      endDate: offsetDate(110 * ONE_DAY),
      maxApplicants: 25,
      attendanceWeight: 20,
      individualTaskWeight: 35,
      groupMilestoneWeight: 35,
      peerReviewWeight: 10,
      instructorKey: "ai-inst",
    },
    {
      key: "dev-2025",
      divisionId: divisions["development"].id,
      title: "Fullstack Web Development Cohort 2025",
      description:
        "Previous year web development cohort. Successfully inducted standout software engineering candidates.",
      status: "COMPLETED",
      applicationOpenAt: offsetDate(-150 * ONE_DAY),
      applicationCloseAt: offsetDate(-130 * ONE_DAY),
      startDate: offsetDate(-120 * ONE_DAY),
      endDate: offsetDate(-30 * ONE_DAY),
      maxApplicants: 45,
      attendanceWeight: 20,
      individualTaskWeight: 40,
      groupMilestoneWeight: 30,
      peerReviewWeight: 10,
      instructorKey: "web-inst",
    },
    {
      key: "cp-2025",
      divisionId: divisions["competitive-programming"].id,
      title: "ICPC National Qualifier Training 2025",
      description: "Historical contest preparation archive.",
      status: "ARCHIVED",
      applicationOpenAt: offsetDate(-280 * ONE_DAY),
      applicationCloseAt: offsetDate(-260 * ONE_DAY),
      startDate: offsetDate(-250 * ONE_DAY),
      endDate: offsetDate(-180 * ONE_DAY),
      maxApplicants: 30,
      attendanceWeight: 25,
      individualTaskWeight: 50,
      groupMilestoneWeight: 15,
      peerReviewWeight: 10,
      instructorKey: "cp-inst",
    },
  ];

  const bootcamps = {};
  for (const def of bootcampDefs) {
    const { key, instructorKey, ...data } = def;
    const id = deterministicUuid(`bootcamp:${key}`);
    const bootcamp = await prisma.bootcamp.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    });
    await ensureRoleAssignment(users[instructorKey].id, "INSTRUCTOR", "BOOTCAMP", bootcamp.id);
    bootcamps[key] = bootcamp;
  }

  console.log(`✅ Seeded ${Object.keys(bootcamps).length} Bootcamps across all 6 lifecycle statuses`);
  return bootcamps;
}

async function seedEnrollments(bootcamps, users) {
  const enrollmentDefs = [
    // Cyber 2026 (ACTIVE) - 4 active students + 1 DROPPED
    {
      key: "cyber26:abebe",
      userKey: "abebe",
      bootcampKey: "cyber-2026",
      status: "STUDENT",
      grantStudentRole: true,
      motivation: "Aiming to lead offensive security and CTF team.",
      experience: "2nd year ASTU CS with Linux and Python scripting background.",
      portfolioUrl: "https://github.com/abebe-bikila-sec",
    },
    {
      key: "cyber26:selam",
      userKey: "selam",
      bootcampKey: "cyber-2026",
      status: "STUDENT",
      grantStudentRole: true,
      motivation: "Top ranking student aiming for binary exploitation excellence.",
      experience: "Inducted Web 2025 alumna expanding into application security.",
      portfolioUrl: "https://github.com/selam-tadesse",
    },
    {
      key: "cyber26:kidus",
      userKey: "kidus",
      bootcampKey: "cyber-2026",
      status: "STUDENT",
      grantStudentRole: true,
      motivation: "Passionate about network traffic analysis and defense.",
      experience: "Built packet inspection utilities in C and Python.",
      portfolioUrl: "https://github.com/kidus-yohannes",
    },
    {
      key: "cyber26:meron",
      userKey: "meron",
      bootcampKey: "cyber-2026",
      status: "STUDENT",
      grantStudentRole: true,
      motivation: "Hardware and embedded security specialist.",
      experience: "ECE coursework in microcontrollers and UART debugging.",
      portfolioUrl: "https://github.com/meron-hailu",
    },
    {
      key: "cyber26:bereket",
      userKey: "bereket",
      bootcampKey: "cyber-2026",
      status: "DROPPED",
      grantStudentRole: false,
      motivation: "Wanted to explore security fundamentals alongside coursework.",
      experience: "Introductory networking knowledge.",
      portfolioUrl: null,
    },

    // Applied AI 2026 (ACTIVE) - 4 active students
    {
      key: "ai26:hana",
      userKey: "hana",
      bootcampKey: "ai-2026",
      status: "STUDENT",
      grantStudentRole: true,
      motivation: "Focused on building reliable RAG pipelines for Amharic NLP.",
      experience: "PyTorch, scikit-learn, and FastAPI experience.",
      portfolioUrl: "https://github.com/hana-girma",
    },
    {
      key: "ai26:solomon",
      userKey: "solomon",
      bootcampKey: "ai-2026",
      status: "STUDENT",
      grantStudentRole: true,
      motivation: "Interested in LLM evaluation and agent orchestration.",
      experience: "Data science internship and Kaggle competitions.",
      portfolioUrl: "https://github.com/solomon-bekele",
    },
    {
      key: "ai26:selam",
      userKey: "selam",
      bootcampKey: "ai-2026",
      status: "STUDENT",
      grantStudentRole: true,
      motivation: "Applying AI security & prompt injection defense principles.",
      experience: "Fullstack + security foundation.",
      portfolioUrl: "https://github.com/selam-tadesse",
    },
    {
      key: "ai26:kidus",
      userKey: "kidus",
      bootcampKey: "ai-2026",
      status: "STUDENT",
      grantStudentRole: true,
      motivation: "Exploring vector search and anomaly detection models.",
      experience: "Python and linear algebra coursework.",
      portfolioUrl: "https://github.com/kidus-yohannes",
    },

    // Web 2026 (OPEN) - 1 pre-enrolled student, 1 APPLICANT, 1 APPLICANT_REJECTED
    {
      key: "dev26:abebe",
      userKey: "abebe",
      bootcampKey: "dev-2026",
      status: "STUDENT",
      grantStudentRole: true,
      motivation: "Eager to expand into production distributed backend architecture.",
      experience: "Completed intro web stack, built club portal prototype.",
      portfolioUrl: "https://github.com/abebe-bikila-sec",
    },
    {
      key: "dev26:chaltu",
      userKey: "chaltu",
      bootcampKey: "dev-2026",
      status: "APPLICANT",
      grantStudentRole: false,
      motivation: "Passionate about UI/UX and fullstack web design. Want to build campus tools.",
      experience: "Self-taught HTML/CSS/JavaScript and basic Node.js.",
      portfolioUrl: "https://github.com/chaltu-desta",
    },
    {
      key: "dev26:dawit",
      userKey: "dawit",
      bootcampKey: "dev-2026",
      status: "APPLICANT_REJECTED",
      grantStudentRole: false,
      motivation: "Looking to switch from Civil to Software.",
      experience: "No previous programming experience.",
      portfolioUrl: null,
    },

    // CP Winter Camp 2026 (SCREENING)
    {
      key: "cp26:bereket",
      userKey: "bereket",
      bootcampKey: "cp-2026",
      status: "APPLICANT",
      grantStudentRole: false,
      motivation: "Preparing for the Ethiopian Collegiate Programming Contest.",
      experience: "Solved 180+ problems on Codeforces (Specialist).",
      portfolioUrl: "https://codeforces.com/profile/bereket_t",
    },
    {
      key: "cp26:chaltu",
      userKey: "chaltu",
      bootcampKey: "cp-2026",
      status: "APPLICANT",
      grantStudentRole: false,
      motivation: "Strengthening algorithmic foundations for technical interviews.",
      experience: "Completed Data Structures and Algorithms course.",
      portfolioUrl: null,
    },
    {
      key: "cp26:dawit",
      userKey: "dawit",
      bootcampKey: "cp-2026",
      status: "APPLICANT_REJECTED",
      grantStudentRole: false,
      motivation: "Curious about competitive programming.",
      experience: "Did not complete screening qualifier problem set.",
      portfolioUrl: null,
    },

    // Web Cohort 2025 (COMPLETED) - INDUCTED & NOT_INDUCTED
    {
      key: "dev25:selam",
      userKey: "selam",
      bootcampKey: "dev-2025",
      status: "INDUCTED",
      grantStudentRole: false,
      motivation: "Graduated with honors in fullstack engineering.",
      experience: "Built club attendance & project showcase platform.",
      portfolioUrl: "https://github.com/selam-tadesse",
    },
    {
      key: "dev25:abebe",
      userKey: "abebe",
      bootcampKey: "dev-2025",
      status: "INDUCTED",
      grantStudentRole: false,
      motivation: "Completed all capstone milestones and peer reviews.",
      experience: "Backend API design with Express & PostgreSQL.",
      portfolioUrl: "https://github.com/abebe-bikila-sec",
    },
    {
      key: "dev25:yared",
      userKey: "yared",
      bootcampKey: "dev-2025",
      status: "NOT_INDUCTED",
      grantStudentRole: false,
      motivation: "Wanted to learn fullstack React and PostgreSQL.",
      experience: "Basic JavaScript familiarity.",
      portfolioUrl: null,
    },
  ];

  const enrollments = {};
  for (const def of enrollmentDefs) {
    const user = users[def.userKey];
    const bootcamp = bootcamps[def.bootcampKey];
    const id = deterministicUuid(`enrollment:${def.key}`);

    const enr = await prisma.enrollment.upsert({
      where: { userId_bootcampId: { userId: user.id, bootcampId: bootcamp.id } },
      update: {
        status: def.status,
        motivation: def.motivation,
        experience: def.experience,
        portfolioUrl: def.portfolioUrl,
      },
      create: {
        id,
        userId: user.id,
        bootcampId: bootcamp.id,
        status: def.status,
        motivation: def.motivation,
        experience: def.experience,
        portfolioUrl: def.portfolioUrl,
      },
    });

    if (def.grantStudentRole) {
      await ensureRoleAssignment(user.id, "STUDENT", "BOOTCAMP", bootcamp.id);
    }

    enrollments[def.key] = enr;
  }

  console.log(`✅ Seeded ${Object.keys(enrollments).length} Enrollments (covering all EnrollmentStatus values)`);
  return enrollments;
}

async function seedCyberBootcampOperations(bootcamps, users) {
  const bootcamp = bootcamps["cyber-2026"];
  const instructorId = users["cyber-inst"].id;

  // ── Sessions (all 5 SessionStatus values) ───────────────────────────────────
  const sessionDefs = [
    {
      key: "cyber:s1",
      title: "Session 1: Linux Internals, Bash Scripting & Network Recon",
      description:
        "Kernel architecture, process management, shell automation, and active port scanning with Nmap.",
      location: "Lab 402 / Block 513",
      startTime: dayAt(-14, 9, 0),
      endTime: dayAt(-14, 12, 0),
      status: "COMPLETED",
      rejectionNote: null,
    },
    {
      key: "cyber:s2",
      title: "Session 2: Web App Penetration Testing & OWASP Top 10",
      description:
        "Hands-on injection exploitation, cross-site scripting (XSS), CSRF mitigations, and JWT validation bypasses.",
      location: "ASTU Main Computer Lab B",
      startTime: offsetDate(-20 * ONE_MINUTE),
      endTime: offsetDate(100 * ONE_MINUTE),
      status: "APPROVED",
      rejectionNote: null,
    },
    {
      key: "cyber:s3",
      title: "Session 3: Binary Exploitation & Memory Safety Fundamentals",
      description:
        "Stack overflows, return-oriented programming (ROP chains), ASLR/DEP mitigations, and Ghidra decompilation.",
      location: "Room 304, ICT Complex",
      startTime: dayAt(4, 14, 0),
      endTime: dayAt(4, 17, 0),
      status: "APPROVED",
      rejectionNote: null,
    },
    {
      key: "cyber:s4",
      title: "Session 4: Malware Analysis Sandbox Engineering",
      description:
        "Static and dynamic analysis of real-world ransomware samples inside isolated hypervisor sandboxes.",
      location: "CSEC Security Lab 1",
      startTime: dayAt(11, 10, 0),
      endTime: dayAt(11, 12, 0),
      status: "PENDING",
      rejectionNote: null,
    },
    {
      key: "cyber:s5",
      title: "Session 5: RF Spectrum & Hardware Signal Jamming Lab",
      description: "Software-defined radio signal interception and active jamming demonstrations.",
      location: "ECE Signal Lab 201",
      startTime: dayAt(6, 15, 0),
      endTime: dayAt(6, 17, 0),
      status: "REJECTED",
      rejectionNote:
        "Requires prior campus RF compliance clearance and shielded Faraday enclosure approval.",
    },
    {
      key: "cyber:s6",
      title: "Guest Briefing: East Africa CERT Threat Landscape",
      description: "Guest analyst briefing on regional incident response workflows.",
      location: "Auditorium B / Zoom Hybrid",
      startTime: dayAt(-3, 16, 0),
      endTime: dayAt(-3, 18, 0),
      status: "CANCELLED",
      rejectionNote: null,
    },
  ];

  const sessions = {};
  for (const def of sessionDefs) {
    const { key, ...data } = def;
    const id = deterministicUuid(`session:${key}`);
    sessions[key] = await prisma.session.upsert({
      where: { id },
      update: data,
      create: {
        id,
        bootcampId: bootcamp.id,
        instructorId,
        ...data,
      },
    });
  }

  // Active PIN for live Session 2
  const codeExpiresAt = offsetDate(45 * ONE_MINUTE);
  await prisma.attendanceCode.upsert({
    where: { sessionId: sessions["cyber:s2"].id },
    update: {
      code: "749201",
      windowMinutes: 65,
      openedAt: offsetDate(-20 * ONE_MINUTE),
      expiresAt: codeExpiresAt,
    },
    create: {
      id: deterministicUuid("att-code:cyber:s2"),
      sessionId: sessions["cyber:s2"].id,
      code: "749201",
      windowMinutes: 65,
      openedAt: offsetDate(-20 * ONE_MINUTE),
      expiresAt: codeExpiresAt,
    },
  });

  // Attendance Records covering PRESENT, LATE, EXCUSED, ABSENT
  const attendanceDefs = [
    {
      sessionKey: "cyber:s1",
      userKey: "selam",
      status: "PRESENT",
      submittedAt: new Date(sessions["cyber:s1"].startTime.getTime() + 5 * ONE_MINUTE),
      overrideNote: null,
    },
    {
      sessionKey: "cyber:s1",
      userKey: "abebe",
      status: "PRESENT",
      submittedAt: new Date(sessions["cyber:s1"].startTime.getTime() + 12 * ONE_MINUTE),
      overrideNote: null,
    },
    {
      sessionKey: "cyber:s1",
      userKey: "kidus",
      status: "LATE",
      submittedAt: new Date(sessions["cyber:s1"].startTime.getTime() + 35 * ONE_MINUTE),
      overrideNote: "Arrived 35m late due to campus shuttle delay.",
    },
    {
      sessionKey: "cyber:s1",
      userKey: "meron",
      status: "EXCUSED",
      submittedAt: null,
      overrideNote: "Represented ASTU at national robotics qualifiers.",
    },
    {
      sessionKey: "cyber:s1",
      userKey: "bereket",
      status: "ABSENT",
      submittedAt: null,
      overrideNote: null,
    },
    // Session 2 live check-ins: Selam checked in; Abebe intentionally NOT checked in yet for PIN 749201 test
    {
      sessionKey: "cyber:s2",
      userKey: "selam",
      status: "PRESENT",
      submittedAt: offsetDate(-15 * ONE_MINUTE),
      overrideNote: null,
    },
    {
      sessionKey: "cyber:s2",
      userKey: "kidus",
      status: "PRESENT",
      submittedAt: offsetDate(-10 * ONE_MINUTE),
      overrideNote: null,
    },
  ];

  for (const a of attendanceDefs) {
    const sessionId = sessions[a.sessionKey].id;
    const userId = users[a.userKey].id;
    await prisma.attendanceRecord.upsert({
      where: { sessionId_userId: { sessionId, userId } },
      update: { status: a.status, submittedAt: a.submittedAt, overrideNote: a.overrideNote },
      create: {
        id: deterministicUuid(`att:${a.sessionKey}:${a.userKey}`),
        sessionId,
        userId,
        status: a.status,
        submittedAt: a.submittedAt,
        overrideNote: a.overrideNote,
      },
    });
  }

  // Session Feedback
  const feedbackDefs = [
    {
      sessionKey: "cyber:s1",
      userKey: "selam",
      rating: 5,
      comment: "Incredible hands-on depth with bash piping and socket programming.",
    },
    {
      sessionKey: "cyber:s1",
      userKey: "abebe",
      rating: 4,
      comment: "Very informative. More Wireshark capture time would be awesome.",
    },
    {
      sessionKey: "cyber:s1",
      userKey: "kidus",
      rating: 5,
      comment: "Nmap NSE scripting walkthrough was super practical.",
    },
  ];

  for (const f of feedbackDefs) {
    const sessionId = sessions[f.sessionKey].id;
    const userId = users[f.userKey].id;
    await prisma.sessionFeedback.upsert({
      where: { sessionId_userId: { sessionId, userId } },
      update: { rating: f.rating, comment: f.comment },
      create: {
        id: deterministicUuid(`feedback:${f.sessionKey}:${f.userKey}`),
        sessionId,
        userId,
        rating: f.rating,
        comment: f.comment,
      },
    });
  }

  // ── Tasks ───────────────────────────────────────────────────────────────────
  const task1 = await prisma.task.upsert({
    where: { id: deterministicUuid("task:cyber:lab1") },
    update: { deadline: offsetDate(-7 * ONE_DAY) },
    create: {
      id: deterministicUuid("task:cyber:lab1"),
      bootcampId: bootcamp.id,
      type: "INDIVIDUAL",
      title: "Lab 1: Network Traffic Dissection & Threat Hunt",
      description:
        "Analyze provided PCAP capture files, identify beaconing malware, and write Snort IDS detection rules.",
      instructions: "Submit an executive investigation summary and the verified snort.rules file.",
      submissionType: "FILE",
      deadline: offsetDate(-7 * ONE_DAY),
      maxScore: 100,
      allowLateSubmission: true,
      latePenaltyPercent: 10,
      allowResubmission: true,
      peerReviewRequired: false,
    },
  });

  const task2 = await prisma.task.upsert({
    where: { id: deterministicUuid("task:cyber:lab2") },
    update: { deadline: offsetDate(4 * ONE_DAY) },
    create: {
      id: deterministicUuid("task:cyber:lab2"),
      bootcampId: bootcamp.id,
      type: "INDIVIDUAL",
      title: "Lab 2: Automated SQL Injection & Blind Exploit Suite",
      description:
        "Develop a Python script that discovers time-based blind SQL injection vulnerabilities and extracts database schema metadata.",
      instructions:
        "Push your repository with automated tests and submit your public GitHub repository link.",
      submissionType: "GITHUB_LINK",
      deadline: offsetDate(4 * ONE_DAY),
      maxScore: 100,
      allowLateSubmission: false,
      allowResubmission: true,
      peerReviewRequired: false,
    },
  });

  const capstoneM1 = await prisma.task.upsert({
    where: { id: deterministicUuid("task:cyber:capstone-m1") },
    update: { deadline: offsetDate(10 * ONE_DAY) },
    create: {
      id: deterministicUuid("task:cyber:capstone-m1"),
      bootcampId: bootcamp.id,
      type: "GROUP_MILESTONE",
      milestoneNumber: 1,
      title: "Capstone Milestone 1: Zero-Trust Security Architecture & Threat Model",
      description:
        "Produce comprehensive STRIDE threat modeling diagrams and architecture specifications for an enterprise microservices banking portal.",
      instructions:
        "Team leaders must submit both the architecture document and the infrastructure GitHub repo.",
      submissionType: "BOTH",
      deadline: offsetDate(10 * ONE_DAY),
      maxScore: 100,
      allowLateSubmission: false,
      allowResubmission: true,
      peerReviewRequired: true,
    },
  });

  // ── Individual Submissions (GRADED, RETURNED, version 2 resubmission, NEEDS_IMPROVEMENT, SUBMITTED)
  const indSubDefs = [
    {
      key: "cyber:lab1:selam:v1",
      taskId: task1.id,
      userId: users["selam"].id,
      version: 1,
      fileUrl: "https://csec-astu.storage/labs/selam_pcap_analysis.pdf",
      githubUrl: null,
      status: "GRADED",
      score: 98,
      qualFlag: "EXCELLENT",
      feedback: "Impeccable Snort rule specificity and accurate timeline reconstruction.",
      submittedAt: offsetDate(-8 * ONE_DAY),
      gradedAt: offsetDate(-6 * ONE_DAY),
      gradedBy: instructorId,
    },
    {
      key: "cyber:lab1:abebe:v1",
      taskId: task1.id,
      userId: users["abebe"].id,
      version: 1,
      fileUrl: "https://csec-astu.storage/labs/abebe_pcap_report.pdf",
      githubUrl: null,
      status: "GRADED",
      score: 86,
      qualFlag: "SATISFACTORY",
      feedback: "Great analysis of TCP handshakes; minor false positive in DNS query extraction.",
      submittedAt: offsetDate(-7 * ONE_DAY),
      gradedAt: offsetDate(-6 * ONE_DAY),
      gradedBy: instructorId,
    },
    {
      key: "cyber:lab1:kidus:v1",
      taskId: task1.id,
      userId: users["kidus"].id,
      version: 1,
      fileUrl: "https://csec-astu.storage/labs/kidus_pcap_report.pdf",
      githubUrl: null,
      status: "GRADED",
      score: 64,
      qualFlag: "NEEDS_IMPROVEMENT",
      feedback:
        "Identified C2 IP correctly, but missed HTTP exfiltration payload and Snort sid formatting.",
      submittedAt: offsetDate(-6 * ONE_DAY),
      gradedAt: offsetDate(-5 * ONE_DAY),
      gradedBy: instructorId,
    },
    // Meron: v1 RETURNED, v2 resubmitted and awaiting grading
    {
      key: "cyber:lab1:meron:v1",
      taskId: task1.id,
      userId: users["meron"].id,
      version: 1,
      fileUrl: "https://csec-astu.storage/labs/meron_pcap_v1.pdf",
      githubUrl: null,
      status: "RETURNED",
      score: null,
      qualFlag: "NEEDS_IMPROVEMENT",
      feedback: "Attached wrong PCAP summary appendix. Please resubmit with verified snort.rules.",
      submittedAt: offsetDate(-7 * ONE_DAY),
      gradedAt: offsetDate(-6 * ONE_DAY),
      gradedBy: instructorId,
    },
    {
      key: "cyber:lab1:meron:v2",
      taskId: task1.id,
      userId: users["meron"].id,
      version: 2,
      fileUrl: "https://csec-astu.storage/labs/meron_pcap_v2_fixed.pdf",
      githubUrl: null,
      status: "SUBMITTED",
      score: null,
      qualFlag: null,
      feedback: null,
      submittedAt: offsetDate(-4 * ONE_DAY),
      gradedAt: null,
      gradedBy: null,
    },
    // Lab 2 pending submission
    {
      key: "cyber:lab2:selam:v1",
      taskId: task2.id,
      userId: users["selam"].id,
      version: 1,
      fileUrl: null,
      githubUrl: "https://github.com/selam-tadesse/csec-blind-sqli-suite",
      status: "SUBMITTED",
      score: null,
      qualFlag: null,
      feedback: null,
      submittedAt: offsetDate(-2 * ONE_HOUR),
      gradedAt: null,
      gradedBy: null,
    },
  ];

  for (const s of indSubDefs) {
    const { key, ...data } = s;
    const id = deterministicUuid(`submission:${key}`);
    await prisma.submission.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    });
  }

  // ── Groups & Group Submissions & Peer Reviews ───────────────────────────────
  const alphaGroup = await prisma.group.upsert({
    where: { id: deterministicUuid("group:cyber:alpha") },
    update: { name: "CyberDefenders Squad Alpha" },
    create: {
      id: deterministicUuid("group:cyber:alpha"),
      bootcampId: bootcamp.id,
      name: "CyberDefenders Squad Alpha",
    },
  });

  const phoenixGroup = await prisma.group.upsert({
    where: { id: deterministicUuid("group:cyber:phoenix") },
    update: { name: "RedTeam Phoenix" },
    create: {
      id: deterministicUuid("group:cyber:phoenix"),
      bootcampId: bootcamp.id,
      name: "RedTeam Phoenix",
    },
  });

  const groupMemberDefs = [
    { group: alphaGroup, groupKey: "alpha", userKey: "abebe", isLeader: true },
    { group: alphaGroup, groupKey: "alpha", userKey: "selam", isLeader: false },
    { group: phoenixGroup, groupKey: "phoenix", userKey: "kidus", isLeader: true },
    { group: phoenixGroup, groupKey: "phoenix", userKey: "meron", isLeader: false },
  ];

  for (const m of groupMemberDefs) {
    const userId = users[m.userKey].id;
    await prisma.groupMember.upsert({
      where: { groupId_userId: { groupId: m.group.id, userId } },
      update: { isLeader: m.isLeader },
      create: {
        id: deterministicUuid(`group-member:cyber:${m.groupKey}:${m.userKey}`),
        groupId: m.group.id,
        userId,
        isLeader: m.isLeader,
      },
    });
  }

  const alphaSub = await prisma.submission.upsert({
    where: { id: deterministicUuid("submission:cyber:capstone:alpha") },
    update: { submittedAt: offsetDate(-1 * ONE_DAY) },
    create: {
      id: deterministicUuid("submission:cyber:capstone:alpha"),
      taskId: capstoneM1.id,
      groupId: alphaGroup.id,
      version: 1,
      fileUrl: "https://csec-astu.storage/capstone/cyberdefenders_threat_model.pdf",
      githubUrl: "https://github.com/csec-astu/cyberdefenders-banking-core",
      status: "SUBMITTED",
      submittedAt: offsetDate(-1 * ONE_DAY),
    },
  });

  const phoenixSub = await prisma.submission.upsert({
    where: { id: deterministicUuid("submission:cyber:capstone:phoenix") },
    update: { submittedAt: offsetDate(-2 * ONE_DAY) },
    create: {
      id: deterministicUuid("submission:cyber:capstone:phoenix"),
      taskId: capstoneM1.id,
      groupId: phoenixGroup.id,
      version: 1,
      fileUrl: "https://csec-astu.storage/capstone/redteam_phoenix_architecture.pdf",
      githubUrl: "https://github.com/csec-astu/phoenix-zero-trust",
      status: "GRADED",
      score: 89,
      qualFlag: "EXCELLENT",
      feedback: "Thorough STRIDE matrix and clean mTLS service mesh specification.",
      submittedAt: offsetDate(-2 * ONE_DAY),
      gradedAt: offsetDate(-12 * ONE_HOUR),
      gradedBy: instructorId,
    },
  });

  const peerReviewDefs = [
    {
      subId: alphaSub.id,
      subKey: "alpha",
      reviewerKey: "selam",
      revieweeKey: "abebe",
      rating: 5,
      comment: "Abebe orchestrated the threat analysis meetings seamlessly and handled the DFD diagrams.",
    },
    {
      subId: alphaSub.id,
      subKey: "alpha",
      reviewerKey: "abebe",
      revieweeKey: "selam",
      rating: 5,
      comment: "Exceptional STRIDE breakdown and detailed mitigation matrix.",
    },
    {
      subId: phoenixSub.id,
      subKey: "phoenix",
      reviewerKey: "kidus",
      revieweeKey: "meron",
      rating: 4,
      comment: "Strong IAM boundary modeling and key rotation diagram.",
    },
    {
      subId: phoenixSub.id,
      subKey: "phoenix",
      reviewerKey: "meron",
      revieweeKey: "kidus",
      rating: 5,
      comment: "Great leadership and infrastructure-as-code Terraform templates.",
    },
  ];

  for (const pr of peerReviewDefs) {
    const reviewerId = users[pr.reviewerKey].id;
    const revieweeId = users[pr.revieweeKey].id;
    await prisma.peerReview.upsert({
      where: {
        submissionId_reviewerId_revieweeId: {
          submissionId: pr.subId,
          reviewerId,
          revieweeId,
        },
      },
      update: { rating: pr.rating, comment: pr.comment },
      create: {
        id: deterministicUuid(`peer-review:cyber:${pr.subKey}:${pr.reviewerKey}->${pr.revieweeKey}`),
        submissionId: pr.subId,
        reviewerId,
        revieweeId,
        rating: pr.rating,
        comment: pr.comment,
      },
    });
  }

  return { sessions, task1, task2, capstoneM1, alphaGroup, phoenixGroup };
}

async function seedAiBootcampOperations(bootcamps, users) {
  const bootcamp = bootcamps["ai-2026"];
  const instructorId = users["ai-inst"].id;

  const s1 = await prisma.session.upsert({
    where: { id: deterministicUuid("session:ai:s1") },
    update: { startTime: dayAt(-7, 14, 0), endTime: dayAt(-7, 17, 0) },
    create: {
      id: deterministicUuid("session:ai:s1"),
      bootcampId: bootcamp.id,
      instructorId,
      title: "Session 1: Transformer Architecture & Tokenization Internals",
      description: "Self-attention math, positional embeddings, BPE tokenizers, and PyTorch profiling.",
      location: "AI Research Lab 105",
      startTime: dayAt(-7, 14, 0),
      endTime: dayAt(-7, 17, 0),
      status: "COMPLETED",
    },
  });

  const s2 = await prisma.session.upsert({
    where: { id: deterministicUuid("session:ai:s2") },
    update: { startTime: offsetDate(-15 * ONE_MINUTE), endTime: offsetDate(105 * ONE_MINUTE), status: "APPROVED" },
    create: {
      id: deterministicUuid("session:ai:s2"),
      bootcampId: bootcamp.id,
      instructorId,
      title: "Session 2: Production RAG Pipelines & Hybrid Vector Search",
      description: "Dense/sparse retrieval, reranking, chunking strategies, and citation grounding.",
      location: "AI Research Lab 105",
      startTime: offsetDate(-15 * ONE_MINUTE),
      endTime: offsetDate(105 * ONE_MINUTE),
      status: "APPROVED",
    },
  });

  await prisma.attendanceCode.upsert({
    where: { sessionId: s2.id },
    update: { code: "518304", windowMinutes: 60, openedAt: offsetDate(-15 * ONE_MINUTE), expiresAt: offsetDate(45 * ONE_MINUTE) },
    create: {
      id: deterministicUuid("att-code:ai:s2"),
      sessionId: s2.id,
      code: "518304",
      windowMinutes: 60,
      openedAt: offsetDate(-15 * ONE_MINUTE),
      expiresAt: offsetDate(45 * ONE_MINUTE),
    },
  });

  const s3 = await prisma.session.upsert({
    where: { id: deterministicUuid("session:ai:s3") },
    update: { startTime: dayAt(7, 14, 0), endTime: dayAt(7, 17, 0) },
    create: {
      id: deterministicUuid("session:ai:s3"),
      bootcampId: bootcamp.id,
      instructorId,
      title: "Session 3: Agentic Tool Calling & Automated Eval Harnesses",
      description: "Structured outputs, trajectory evals, and latency/cost optimization.",
      location: "Room 208, Block 510",
      startTime: dayAt(7, 14, 0),
      endTime: dayAt(7, 17, 0),
      status: "PENDING",
    },
  });

  for (const [uKey, status] of [
    ["hana", "PRESENT"],
    ["solomon", "PRESENT"],
    ["selam", "PRESENT"],
    ["kidus", "LATE"],
  ]) {
    await prisma.attendanceRecord.upsert({
      where: { sessionId_userId: { sessionId: s1.id, userId: users[uKey].id } },
      update: { status },
      create: {
        id: deterministicUuid(`att:ai:s1:${uKey}`),
        sessionId: s1.id,
        userId: users[uKey].id,
        status,
        submittedAt: new Date(s1.startTime.getTime() + (status === "LATE" ? 28 : 6) * ONE_MINUTE),
      },
    });
  }

  await prisma.sessionFeedback.upsert({
    where: { sessionId_userId: { sessionId: s1.id, userId: users["hana"].id } },
    update: { rating: 5, comment: "Clear derivation of multi-head attention and KV caching." },
    create: {
      id: deterministicUuid("feedback:ai:s1:hana"),
      sessionId: s1.id,
      userId: users["hana"].id,
      rating: 5,
      comment: "Clear derivation of multi-head attention and KV caching.",
    },
  });

  const aiLab1 = await prisma.task.upsert({
    where: { id: deterministicUuid("task:ai:lab1") },
    update: { deadline: offsetDate(-2 * ONE_DAY) },
    create: {
      id: deterministicUuid("task:ai:lab1"),
      bootcampId: bootcamp.id,
      type: "INDIVIDUAL",
      title: "Lab 1: Build a Mini-GPT Tokenizer & Attention Block",
      description: "Implement BPE tokenization and causal self-attention from scratch in PyTorch.",
      instructions: "Submit your GitHub repo with unit tests passing.",
      submissionType: "GITHUB_LINK",
      deadline: offsetDate(-2 * ONE_DAY),
      maxScore: 100,
      allowLateSubmission: true,
      latePenaltyPercent: 5,
      allowResubmission: true,
    },
  });

  const aiCapstone = await prisma.task.upsert({
    where: { id: deterministicUuid("task:ai:capstone-m1") },
    update: { deadline: offsetDate(14 * ONE_DAY) },
    create: {
      id: deterministicUuid("task:ai:capstone-m1"),
      bootcampId: bootcamp.id,
      type: "GROUP_MILESTONE",
      milestoneNumber: 1,
      title: "Capstone Milestone 1: ASTU Academic Assistant RAG Prototype",
      description: "Index ASTU academic regulations and deliver a grounded Q&A API with eval metrics.",
      instructions: "Submit system architecture PDF and GitHub repository.",
      submissionType: "BOTH",
      deadline: offsetDate(14 * ONE_DAY),
      maxScore: 100,
      peerReviewRequired: true,
    },
  });

  await prisma.submission.upsert({
    where: { id: deterministicUuid("submission:ai:lab1:hana:v1") },
    update: {},
    create: {
      id: deterministicUuid("submission:ai:lab1:hana:v1"),
      taskId: aiLab1.id,
      userId: users["hana"].id,
      version: 1,
      githubUrl: "https://github.com/hana-girma/minigpt-pytorch",
      status: "GRADED",
      score: 95,
      qualFlag: "EXCELLENT",
      feedback: "Clean vectorized attention masks and thorough tokenizer edge-case tests.",
      submittedAt: offsetDate(-3 * ONE_DAY),
      gradedAt: offsetDate(-1 * ONE_DAY),
      gradedBy: instructorId,
    },
  });

  await prisma.submission.upsert({
    where: { id: deterministicUuid("submission:ai:lab1:solomon:v1") },
    update: {},
    create: {
      id: deterministicUuid("submission:ai:lab1:solomon:v1"),
      taskId: aiLab1.id,
      userId: users["solomon"].id,
      version: 1,
      githubUrl: "https://github.com/solomon-bekele/bpe-attention-lab",
      status: "GRADED",
      score: 84,
      qualFlag: "SATISFACTORY",
      feedback: "Solid attention block; add dropout regularization tests.",
      submittedAt: offsetDate(-3 * ONE_DAY),
      gradedAt: offsetDate(-1 * ONE_DAY),
      gradedBy: instructorId,
    },
  });

  const aiGroup = await prisma.group.upsert({
    where: { id: deterministicUuid("group:ai:navigators") },
    update: { name: "Neural Navigators" },
    create: {
      id: deterministicUuid("group:ai:navigators"),
      bootcampId: bootcamp.id,
      name: "Neural Navigators",
    },
  });

  for (const [uKey, isLeader] of [
    ["hana", true],
    ["solomon", false],
    ["selam", false],
    ["kidus", false],
  ]) {
    await prisma.groupMember.upsert({
      where: { groupId_userId: { groupId: aiGroup.id, userId: users[uKey].id } },
      update: { isLeader },
      create: {
        id: deterministicUuid(`group-member:ai:navigators:${uKey}`),
        groupId: aiGroup.id,
        userId: users[uKey].id,
        isLeader,
      },
    });
  }

  const aiGroupSub = await prisma.submission.upsert({
    where: { id: deterministicUuid("submission:ai:capstone:navigators") },
    update: {},
    create: {
      id: deterministicUuid("submission:ai:capstone:navigators"),
      taskId: aiCapstone.id,
      groupId: aiGroup.id,
      version: 1,
      fileUrl: "https://csec-astu.storage/capstone/neural_navigators_rag_spec.pdf",
      githubUrl: "https://github.com/csec-astu/neural-navigators-rag",
      status: "GRADED",
      score: 91,
      qualFlag: "EXCELLENT",
      feedback: "High retrieval recall@5 and well-structured evaluation dataset.",
      submittedAt: offsetDate(-1 * ONE_DAY),
      gradedAt: offsetDate(-6 * ONE_HOUR),
      gradedBy: instructorId,
    },
  });

  await prisma.peerReview.upsert({
    where: {
      submissionId_reviewerId_revieweeId: {
        submissionId: aiGroupSub.id,
        reviewerId: users["solomon"].id,
        revieweeId: users["hana"].id,
      },
    },
    update: { rating: 5 },
    create: {
      id: deterministicUuid("peer-review:ai:navigators:solomon->hana"),
      submissionId: aiGroupSub.id,
      reviewerId: users["solomon"].id,
      revieweeId: users["hana"].id,
      rating: 5,
      comment: "Led the chunking pipeline and benchmark suite cleanly.",
    },
  });

  return { s1, s2, s3 };
}

async function seedCompletedCohortAndInduction(bootcamps, enrollments, users, divisions) {
  const bootcamp = bootcamps["dev-2025"];
  const instructorId = users["web-inst"].id;

  // 2 APPROVED historical sessions so attendance signals match real computed scores
  const s1 = await prisma.session.upsert({
    where: { id: deterministicUuid("session:dev25:s1") },
    update: {},
    create: {
      id: deterministicUuid("session:dev25:s1"),
      bootcampId: bootcamp.id,
      instructorId,
      title: "Cohort 2025 Session 1: Relational Modeling & REST APIs",
      description: "PostgreSQL schema design, migrations, and Express routing.",
      location: "Lab 301",
      startTime: dayAt(-110, 9, 0),
      endTime: dayAt(-110, 12, 0),
      status: "APPROVED",
    },
  });

  const s2 = await prisma.session.upsert({
    where: { id: deterministicUuid("session:dev25:s2") },
    update: {},
    create: {
      id: deterministicUuid("session:dev25:s2"),
      bootcampId: bootcamp.id,
      instructorId,
      title: "Cohort 2025 Session 2: React State & Production Deployment",
      description: "Frontend state management, auth flows, and CI/CD.",
      location: "Lab 301",
      startTime: dayAt(-75, 9, 0),
      endTime: dayAt(-75, 12, 0),
      status: "APPROVED",
    },
  });

  // Attendance: Selam 2/2 (100%), Abebe 2/2 (100%), Yared 1/2 (50%)
  const att2025 = [
    { s: s1, sKey: "s1", uKey: "selam", status: "PRESENT" },
    { s: s2, sKey: "s2", uKey: "selam", status: "PRESENT" },
    { s: s1, sKey: "s1", uKey: "abebe", status: "PRESENT" },
    { s: s2, sKey: "s2", uKey: "abebe", status: "LATE" },
    { s: s1, sKey: "s1", uKey: "yared", status: "PRESENT" },
    { s: s2, sKey: "s2", uKey: "yared", status: "ABSENT" },
  ];

  for (const a of att2025) {
    await prisma.attendanceRecord.upsert({
      where: { sessionId_userId: { sessionId: a.s.id, userId: users[a.uKey].id } },
      update: { status: a.status },
      create: {
        id: deterministicUuid(`att:dev25:${a.sKey}:${a.uKey}`),
        sessionId: a.s.id,
        userId: users[a.uKey].id,
        status: a.status,
        submittedAt: a.status === "ABSENT" ? null : a.s.startTime,
      },
    });
  }

  // Tasks: 2 Individual + 1 Group Milestone
  const lab1 = await prisma.task.upsert({
    where: { id: deterministicUuid("task:dev25:lab1") },
    update: {},
    create: {
      id: deterministicUuid("task:dev25:lab1"),
      bootcampId: bootcamp.id,
      type: "INDIVIDUAL",
      title: "2025 Lab 1: Express & Prisma REST Service",
      description: "Build CRUD endpoints with validation and Prisma ORM.",
      submissionType: "GITHUB_LINK",
      deadline: dayAt(-95, 23, 59),
      maxScore: 100,
    },
  });

  const lab2 = await prisma.task.upsert({
    where: { id: deterministicUuid("task:dev25:lab2") },
    update: {},
    create: {
      id: deterministicUuid("task:dev25:lab2"),
      bootcampId: bootcamp.id,
      type: "INDIVIDUAL",
      title: "2025 Lab 2: React Dashboard & Auth Integration",
      description: "Implement JWT login/refresh flow and protected routes.",
      submissionType: "GITHUB_LINK",
      deadline: dayAt(-65, 23, 59),
      maxScore: 100,
    },
  });

  const milestone = await prisma.task.upsert({
    where: { id: deterministicUuid("task:dev25:capstone") },
    update: {},
    create: {
      id: deterministicUuid("task:dev25:capstone"),
      bootcampId: bootcamp.id,
      type: "GROUP_MILESTONE",
      milestoneNumber: 1,
      title: "2025 Final Capstone: Campus Event Portal",
      description: "Fullstack production deployment with automated tests.",
      submissionType: "BOTH",
      deadline: dayAt(-35, 23, 59),
      maxScore: 100,
      peerReviewRequired: true,
    },
  });

  // Individual Graded Submissions matching final weighted scores:
  // Selam: avgInd=95, Milestone=88, Peer=5/5 (100%), Att=100% -> 20 + 38 + 26.4 + 10 = 94.4
  // Abebe: avgInd=81, Milestone=88, Peer=4/5 (80%),  Att=100% -> 20 + 32.4 + 26.4 + 8 = 86.8
  // Yared: avgInd=45, Milestone=88, Peer=2/5 (40%),  Att=50%  -> 10 + 18 + 26.4 + 4   = 58.4
  const dev25Subs = [
    { key: "dev25:l1:selam", taskId: lab1.id, userKey: "selam", score: 96, flag: "EXCELLENT" },
    { key: "dev25:l2:selam", taskId: lab2.id, userKey: "selam", score: 94, flag: "EXCELLENT" },
    { key: "dev25:l1:abebe", taskId: lab1.id, userKey: "abebe", score: 82, flag: "SATISFACTORY" },
    { key: "dev25:l2:abebe", taskId: lab2.id, userKey: "abebe", score: 80, flag: "SATISFACTORY" },
    { key: "dev25:l1:yared", taskId: lab1.id, userKey: "yared", score: 48, flag: "NEEDS_IMPROVEMENT" },
    { key: "dev25:l2:yared", taskId: lab2.id, userKey: "yared", score: 42, flag: "NEEDS_IMPROVEMENT" },
  ];

  for (const s of dev25Subs) {
    await prisma.submission.upsert({
      where: { id: deterministicUuid(`submission:${s.key}`) },
      update: { score: s.score, qualFlag: s.flag, status: "GRADED" },
      create: {
        id: deterministicUuid(`submission:${s.key}`),
        taskId: s.taskId,
        userId: users[s.userKey].id,
        version: 1,
        githubUrl: `https://github.com/csec-astu/${s.key.replace(/:/g, "-")}`,
        status: "GRADED",
        score: s.score,
        qualFlag: s.flag,
        feedback: `Cohort 2025 evaluation (${s.flag}).`,
        submittedAt: dayAt(-66, 18, 0),
        gradedAt: dayAt(-62, 12, 0),
        gradedBy: instructorId,
      },
    });
  }

  const group25 = await prisma.group.upsert({
    where: { id: deterministicUuid("group:dev25:builders") },
    update: { name: "ASTU Builders 2025" },
    create: {
      id: deterministicUuid("group:dev25:builders"),
      bootcampId: bootcamp.id,
      name: "ASTU Builders 2025",
    },
  });

  for (const [uKey, isLeader] of [
    ["selam", true],
    ["abebe", false],
    ["yared", false],
  ]) {
    await prisma.groupMember.upsert({
      where: { groupId_userId: { groupId: group25.id, userId: users[uKey].id } },
      update: { isLeader },
      create: {
        id: deterministicUuid(`group-member:dev25:${uKey}`),
        groupId: group25.id,
        userId: users[uKey].id,
        isLeader,
      },
    });
  }

  const group25Sub = await prisma.submission.upsert({
    where: { id: deterministicUuid("submission:dev25:capstone") },
    update: { score: 88, status: "GRADED" },
    create: {
      id: deterministicUuid("submission:dev25:capstone"),
      taskId: milestone.id,
      groupId: group25.id,
      version: 1,
      fileUrl: "https://csec-astu.storage/capstone/2025_campus_portal.pdf",
      githubUrl: "https://github.com/csec-astu/2025-campus-portal",
      status: "GRADED",
      score: 88,
      qualFlag: "EXCELLENT",
      feedback: "Solid fullstack implementation and clean deployment.",
      submittedAt: dayAt(-36, 20, 0),
      gradedAt: dayAt(-32, 15, 0),
      gradedBy: instructorId,
    },
  });

  const dev25Reviews = [
    { r: "abebe", e: "selam", rating: 5, comment: "Outstanding frontend & API leadership." },
    { r: "selam", e: "abebe", rating: 4, comment: "Reliable backend implementation and PR reviews." },
    { r: "selam", e: "yared", rating: 2, comment: "Missed several sprint check-ins and integration tasks." },
  ];

  for (const pr of dev25Reviews) {
    await prisma.peerReview.upsert({
      where: {
        submissionId_reviewerId_revieweeId: {
          submissionId: group25Sub.id,
          reviewerId: users[pr.r].id,
          revieweeId: users[pr.e].id,
        },
      },
      update: { rating: pr.rating, comment: pr.comment },
      create: {
        id: deterministicUuid(`peer-review:dev25:${pr.r}->${pr.e}`),
        submissionId: group25Sub.id,
        reviewerId: users[pr.r].id,
        revieweeId: users[pr.e].id,
        rating: pr.rating,
        comment: pr.comment,
      },
    });
  }

  // Induction Decisions aligned with computed weighted scores
  const decisions = [
    {
      enrKey: "dev25:selam",
      userKey: "selam",
      decision: "INDUCTED",
      score: 94.4,
      note: "Outstanding technical mastery: 100% session attendance and capstone leadership.",
      decidedByKey: "super-admin",
    },
    {
      enrKey: "dev25:abebe",
      userKey: "abebe",
      decision: "INDUCTED",
      score: 86.8,
      note: "Strong lab completion and consistent peer collaboration.",
      decidedByKey: "dev-admin",
    },
    {
      enrKey: "dev25:yared",
      userKey: "yared",
      decision: "NOT_INDUCTED",
      score: 58.4,
      note: "Low attendance (50%) and individual lab scores below 75% induction threshold.",
      decidedByKey: "dev-admin",
    },
  ];

  for (const d of decisions) {
    const enrollment = enrollments[d.enrKey];
    await prisma.inductionDecision.upsert({
      where: { enrollmentId: enrollment.id },
      update: {
        decision: d.decision,
        computedScoreAtDecision: d.score,
        overrideNote: d.note,
        decidedById: users[d.decidedByKey].id,
        decidedAt: dayAt(-25, 16, 0),
      },
      create: {
        id: deterministicUuid(`induction:${d.enrKey}`),
        enrollmentId: enrollment.id,
        decision: d.decision,
        computedScoreAtDecision: d.score,
        overrideNote: d.note,
        decidedById: users[d.decidedByKey].id,
        decidedAt: dayAt(-25, 16, 0),
      },
    });

    if (d.decision === "INDUCTED") {
      await ensureRoleAssignment(users[d.userKey].id, "STUDENT", "DIVISION", divisions["development"].id);
    }
  }

  console.log("✅ Seeded operational data for Cyber 2026, AI 2026, and Completed Web 2025 (with InductionDecisions)");
}

async function seedOpenScreeningDraftPlannedItems(bootcamps, users) {
  // Web 2026 (OPEN) planned sessions
  await prisma.session.upsert({
    where: { id: deterministicUuid("session:dev26:s1") },
    update: { startTime: dayAt(12, 9, 0), endTime: dayAt(12, 12, 0) },
    create: {
      id: deterministicUuid("session:dev26:s1"),
      bootcampId: bootcamps["dev-2026"].id,
      instructorId: users["web-inst"].id,
      title: "Kickoff: Modern PostgreSQL & Express Architecture",
      description: "Onboarding workshop for admitted 2026 Fullstack Web cohort.",
      location: "ICT Auditorium",
      startTime: dayAt(12, 9, 0),
      endTime: dayAt(12, 12, 0),
      status: "APPROVED",
    },
  });

  // CP 2026 (SCREENING) upcoming & pending sessions
  await prisma.session.upsert({
    where: { id: deterministicUuid("session:cp26:s1") },
    update: { startTime: dayAt(15, 14, 0), endTime: dayAt(15, 17, 0) },
    create: {
      id: deterministicUuid("session:cp26:s1"),
      bootcampId: bootcamps["cp-2026"].id,
      instructorId: users["cp-inst"].id,
      title: "Session 1: Graph Traversal, Shortest Paths & DSU",
      description: "Core competitive programming patterns and complexity analysis.",
      location: "Lab 204",
      startTime: dayAt(15, 14, 0),
      endTime: dayAt(15, 17, 0),
      status: "APPROVED",
    },
  });

  // AI Research (DRAFT) planned task
  await prisma.task.upsert({
    where: { id: deterministicUuid("task:ai-draft:lab1") },
    update: { deadline: dayAt(60, 23, 59) },
    create: {
      id: deterministicUuid("task:ai-draft:lab1"),
      bootcampId: bootcamps["ai-research-draft"].id,
      type: "INDIVIDUAL",
      title: "Draft Lab 1: ONNX Edge Quantization Benchmark",
      description: "Compare FP32 vs INT8 inference latency on campus testbeds.",
      submissionType: "GITHUB_LINK",
      deadline: dayAt(60, 23, 59),
      maxScore: 100,
    },
  });
}

async function seedResources(bootcamps, cyberOps, users) {
  const resourceDefs = [
    {
      key: "cyber:linux-guide",
      bootcampId: bootcamps["cyber-2026"].id,
      sessionId: null,
      title: "CSEC Linux & Networking Survival Guide",
      description:
        "Comprehensive cheat sheet covering terminal commands, iptables, routing, and packet manipulation.",
      fileUrl: "https://csec-astu.storage/resources/linux_networking_guide.pdf",
      externalUrl: "https://github.com/csec-astu/linux-networking-guide",
      mimeType: "application/pdf",
      downloadCount: 54,
      uploadedById: users["cyber-inst"].id,
    },
    {
      key: "cyber:owasp-ref",
      bootcampId: bootcamps["cyber-2026"].id,
      sessionId: cyberOps.sessions["cyber:s2"].id,
      title: "OWASP Top 10 Web Exploitation Reference Card",
      description: "Quick reference card distributed for Session 2 labs.",
      fileUrl: null,
      externalUrl: "https://owasp.org/www-project-top-ten/",
      mimeType: null,
      downloadCount: 39,
      uploadedById: users["cyber-inst"].id,
    },
    {
      key: "ai:rag-checklist",
      bootcampId: bootcamps["ai-2026"].id,
      sessionId: null,
      title: "Production RAG Evaluation & Retrieval Checklist",
      description: "Chunking, hybrid BM25+dense fusion, and faithfulness grading rubric.",
      fileUrl: "https://csec-astu.storage/resources/rag_eval_checklist.pdf",
      externalUrl: null,
      mimeType: "application/pdf",
      downloadCount: 41,
      uploadedById: users["ai-inst"].id,
    },
    {
      key: "dev26:fullstack-arch",
      bootcampId: bootcamps["dev-2026"].id,
      sessionId: null,
      title: "Fullstack System Architecture & REST Guidelines",
      description: "Clean architecture blueprint for scalable Node.js & React services.",
      fileUrl: null,
      externalUrl: "https://github.com/csec-astu/fullstack-curriculum-2026",
      mimeType: null,
      downloadCount: 78,
      uploadedById: users["web-inst"].id,
    },
    {
      key: "cp26:icpc-handbook",
      bootcampId: bootcamps["cp-2026"].id,
      sessionId: null,
      title: "CSEC ICPC Algorithms & Templates Notebook",
      description: "C++20 reference templates for graphs, segment trees, and number theory.",
      fileUrl: "https://csec-astu.storage/resources/csec_icpc_notebook.pdf",
      externalUrl: "https://github.com/csec-astu/icpc-templates",
      mimeType: "application/pdf",
      downloadCount: 63,
      uploadedById: users["cp-inst"].id,
    },
    {
      key: "cp25:archive-problems",
      bootcampId: bootcamps["cp-2025"].id,
      sessionId: null,
      title: "2025 Qualifier Problem Set & Editorial Archive",
      description: "Archived contest statements and reference solutions.",
      fileUrl: "https://csec-astu.storage/resources/2025_qualifier_editorials.pdf",
      externalUrl: null,
      mimeType: "application/pdf",
      downloadCount: 112,
      uploadedById: users["cp-inst"].id,
    },
  ];

  for (const r of resourceDefs) {
    const { key, ...data } = r;
    const id = deterministicUuid(`resource:${key}`);
    await prisma.resource.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    });
  }

  console.log(`✅ Seeded ${resourceDefs.length} Resources`);
}

async function seedNotificationsAndAuditLogs(bootcamps, cyberOps, users) {
  const notifications = [
    {
      key: "notif:abebe:session2-inapp",
      userId: users["abebe"].id,
      channel: "IN_APP",
      eventType: "SESSION_REMINDER",
      title: "Session 2 is Active: Web App Penetration Testing",
      body: "Session 2 has started at ASTU Main Computer Lab B. Check in with PIN 749201.",
      metadata: { bootcampId: bootcamps["cyber-2026"].id, sessionId: cyberOps.sessions["cyber:s2"].id },
      readAt: null,
    },
    {
      key: "notif:abebe:lab1-graded-inapp",
      userId: users["abebe"].id,
      channel: "IN_APP",
      eventType: "TASK_GRADED",
      title: "Lab 1 Graded: Network Traffic Dissection",
      body: "Your submission received 86/100 (SATISFACTORY) from Instructor Yonas Kassa.",
      metadata: { taskId: cyberOps.task1.id, score: 86 },
      readAt: offsetDate(-5 * ONE_DAY),
    },
    {
      key: "notif:meron:lab1-returned-tg",
      userId: users["meron"].id,
      channel: "TELEGRAM",
      eventType: "SUBMISSION_RETURNED",
      title: "Lab 1 Returned for Revision",
      body: "Instructor Yonas returned your v1 submission: please attach the verified snort.rules file.",
      metadata: { taskId: cyberOps.task1.id },
      readAt: offsetDate(-5 * ONE_DAY),
    },
    {
      key: "notif:cyber-inst:lab2-sub-inapp",
      userId: users["cyber-inst"].id,
      channel: "IN_APP",
      eventType: "SUBMISSION_RECEIVED",
      title: "New Submission for Lab 2",
      body: "Selamawit Tadesse turned in her GitHub repository for Lab 2: Automated SQL Injection.",
      metadata: { taskId: cyberOps.task2.id, studentId: users["selam"].id },
      readAt: null,
    },
    {
      key: "notif:cyber-admin:session4-pending-inapp",
      userId: users["cyber-admin"].id,
      channel: "IN_APP",
      eventType: "SESSION_PROPOSAL_SUBMITTED",
      title: "Session Proposal Pending Review",
      body: "Instructor Yonas Kassa proposed 'Session 4: Malware Analysis Sandbox Engineering' for review.",
      metadata: { sessionId: cyberOps.sessions["cyber:s4"].id },
      readAt: null,
    },
    {
      key: "notif:hana:ai-session2-tg",
      userId: users["hana"].id,
      channel: "TELEGRAM",
      eventType: "SESSION_REMINDER",
      title: "AI Session 2 Live Now (PIN: 518304)",
      body: "Production RAG Pipelines & Hybrid Vector Search is live in AI Research Lab 105.",
      metadata: { bootcampId: bootcamps["ai-2026"].id },
      readAt: null,
    },
  ];

  for (const n of notifications) {
    const { key, ...data } = n;
    const id = deterministicUuid(key);
    await prisma.notification.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    });
  }

  const auditLogs = [
    {
      key: "audit:cyber-s2-approved",
      actorId: users["cyber-admin"].id,
      action: "SESSION_APPROVED",
      targetType: "SESSION",
      targetId: cyberOps.sessions["cyber:s2"].id,
      metadata: {
        sessionTitle: cyberOps.sessions["cyber:s2"].title,
        room: cyberOps.sessions["cyber:s2"].location,
      },
    },
    {
      key: "audit:cyber-s5-rejected",
      actorId: users["cyber-admin"].id,
      action: "SESSION_REJECTED",
      targetType: "SESSION",
      targetId: cyberOps.sessions["cyber:s5"].id,
      metadata: {
        reason: cyberOps.sessions["cyber:s5"].rejectionNote,
      },
    },
    {
      key: "audit:cyber-s1-att-override",
      actorId: users["cyber-inst"].id,
      action: "ATTENDANCE_OVERRIDE",
      targetType: "ATTENDANCE_RECORD",
      targetId: cyberOps.sessions["cyber:s1"].id,
      metadata: {
        student: "Meron Hailu",
        status: "EXCUSED",
        note: "Represented ASTU at national robotics qualifiers.",
      },
    },
    {
      key: "audit:dev25-induction",
      actorId: users["super-admin"].id,
      action: "INDUCTION_DECISION_FINALIZED",
      targetType: "BOOTCAMP",
      targetId: bootcamps["dev-2025"].id,
      metadata: { inductedCount: 2, totalCandidates: 3 },
    },
    {
      key: "audit:cyber-dropped",
      actorId: users["cyber-admin"].id,
      action: "ENROLLMENT_STATUS_UPDATED",
      targetType: "ENROLLMENT",
      targetId: deterministicUuid("enrollment:cyber26:bereket"),
      metadata: { student: "Bereket Tsegaye", status: "DROPPED" },
    },
  ];

  for (const log of auditLogs) {
    const { key, ...data } = log;
    const id = deterministicUuid(key);
    await prisma.auditLog.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    });
  }

  console.log(`✅ Seeded ${notifications.length} Notifications (IN_APP + TELEGRAM) & ${auditLogs.length} AuditLogs`);
}

function printSummary() {
  console.log("\n========================================================");
  console.log("🎉 SEEDING COMPLETE! DEMO CREDENTIALS:");
  console.log("========================================================");
  console.log("👑 SUPER ADMIN (Admin123!):");
  console.log("   tinsae.melkamu.tk@gmail.com");
  console.log("🏢 DIVISION ADMINS (Admin123!):");
  console.log("   dev.admin@csec.astu.edu.et   | cyber.admin@csec.astu.edu.et");
  console.log("   cp.admin@csec.astu.edu.et    | ai.admin@csec.astu.edu.et");
  console.log("👨‍🏫 INSTRUCTORS (Password123!):");
  console.log("   instructor@csec.astu.edu.et       (Dev)");
  console.log("   cyber.instructor@csec.astu.edu.et (Cyber)");
  console.log("   cp.instructor@csec.astu.edu.et    (CP)");
  console.log("   ai.instructor@csec.astu.edu.et    (AI)");
  console.log("🎓 STUDENTS (Password123!):");
  console.log("   student@csec.astu.edu.et         (Abebe - Cyber/Web/2025 Inducted)");
  console.log("   selam.student@csec.astu.edu.et   (Selamawit - Cyber/AI/2025 Inducted)");
  console.log("   kidus.student@csec.astu.edu.et   (Kidus - Cyber/AI)");
  console.log("   meron.student@csec.astu.edu.et   (Meron - Cyber v2 resubmission)");
  console.log("   hana.student@csec.astu.edu.et    (Hana - AI Squad Leader)");
  console.log("   solomon.student@csec.astu.edu.et (Solomon - AI)");
  console.log("   bereket.student@csec.astu.edu.et (Bereket - Cyber DROPPED / CP APPLICANT)");
  console.log("   yared.student@csec.astu.edu.et   (Yared - 2025 NOT_INDUCTED)");
  console.log("👤 GUESTS / APPLICANTS (Password123!):");
  console.log("   applicant@csec.astu.edu.et          (Chaltu - APPLICANT)");
  console.log("   rejected.applicant@csec.astu.edu.et (Dawit - APPLICANT_REJECTED)");
  console.log("   new.guest@csec.astu.edu.et          (Helen - Fresh Guest)");
  console.log("🔑 LIVE ATTENDANCE PINS:");
  console.log("   Cyber Session 2: 749201  |  AI Session 2: 518304");
  console.log("========================================================\n");
}

async function main() {
  const shouldReset = process.argv.includes("--reset");
  console.log("🌱 ========================================================");
  console.log(`🌱 CSEC-ASTU BMS Seeding (${shouldReset ? "RESET + SEED" : "IDEMPOTENT UPSERT"})`);
  console.log("🌱 ========================================================\n");

  if (shouldReset) {
    await resetDatabase();
  }

  const divisions = await seedDivisions();
  const users = await seedUsers(divisions);
  const bootcamps = await seedBootcamps(divisions, users);
  const enrollments = await seedEnrollments(bootcamps, users);
  const cyberOps = await seedCyberBootcampOperations(bootcamps, users);
  await seedAiBootcampOperations(bootcamps, users);
  await seedCompletedCohortAndInduction(bootcamps, enrollments, users, divisions);
  await seedOpenScreeningDraftPlannedItems(bootcamps, users);
  await seedResources(bootcamps, cyberOps, users);
  await seedNotificationsAndAuditLogs(bootcamps, cyberOps, users);

  printSummary();
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
