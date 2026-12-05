import prisma from "../../config/prisma.js";
import {
  resolveAdminDivisionScope,
  getDivisionBootcampIds,
} from "../../utils/scopeVisibility.js";

// In-memory backing for administrative reporting documents
let memoryReports = [];

export const createReport = async (data) => {
  const report = {
    id: `rep_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    title: data.title,
    content: data.content,
    author: data.author,
    meta: data.meta || {},
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  memoryReports.unshift(report);
  return report;
};

export const getReports = async (filter = {}, options = {}) => {
  return memoryReports;
};

export const getReportById = async (id) => {
  return memoryReports.find((r) => r.id === id) || null;
};

export const updateReport = async (id, data) => {
  const index = memoryReports.findIndex((r) => r.id === id);
  if (index === -1) return null;
  memoryReports[index] = { ...memoryReports[index], ...data, updatedAt: new Date() };
  return memoryReports[index];
};

export const deleteReport = async (id) => {
  const index = memoryReports.findIndex((r) => r.id === id);
  if (index === -1) return null;
  const deleted = memoryReports.splice(index, 1);
  return deleted[0];
};

export const getAnalytics = async ({
  user = null,
  activeRole = null,
  db = prisma,
} = {}) => {
  const adminScope = user
    ? await resolveAdminDivisionScope(user, { activeRole, db })
    : { isSuperAdmin: true, divisionIds: null };

  const scope = adminScope.isSuperAdmin ? "GLOBAL" : "DIVISION";

  let attendanceScope = {};
  let taskScope = {};
  let studentScope = { role: "STUDENT" };
  let submissionScope = {};
  let decisionScope = {};

  if (!adminScope.isSuperAdmin) {
    const bootcampIds = await getDivisionBootcampIds(adminScope.divisionIds, db);
    if (bootcampIds.length === 0) {
      return {
        scope,
        recentAttendanceCount: 0,
        attendanceRate: 0,
        totalTasks: 0,
        totalStudents: 0,
        totalSubmissions: 0,
        submissionRate: 0,
        inductionReadinessRate: 0,
      };
    }

    attendanceScope = { session: { bootcampId: { in: bootcampIds } } };
    taskScope = { bootcampId: { in: bootcampIds } };
    studentScope = {
      role: "STUDENT",
      scopeType: "BOOTCAMP",
      scopeId: { in: bootcampIds },
    };
    submissionScope = { task: { bootcampId: { in: bootcampIds } } };
    decisionScope = { enrollment: { bootcampId: { in: bootcampIds } } };
  }

  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

  const [
    recentAttendanceCount,
    totalAttendanceCount,
    attendedCount,
    totalTasks,
    totalStudents,
    totalSubmissions,
    decisions,
  ] = await Promise.all([
    db.attendanceRecord.count({
      where: {
        ...attendanceScope,
        createdAt: { gte: oneWeekAgo },
      },
    }),
    db.attendanceRecord.count({ where: attendanceScope }),
    db.attendanceRecord.count({
      where: {
        ...attendanceScope,
        status: { in: ["PRESENT", "LATE", "EXCUSED"] },
      },
    }),
    db.task.count({ where: taskScope }),
    db.userRoleAssignment.count({ where: studentScope }),
    db.submission.count({ where: submissionScope }),
    db.inductionDecision.findMany({
      where: decisionScope,
      select: { decision: true, computedScoreAtDecision: true },
    }),
  ]);

  const attendanceRate =
    totalAttendanceCount > 0
      ? Math.min(Math.round((attendedCount / totalAttendanceCount) * 100), 100)
      : 0;

  let submissionRate = 0;
  if (totalTasks > 0 && totalStudents > 0) {
    submissionRate = Math.min(
      Math.round((totalSubmissions / (totalTasks * totalStudents)) * 100),
      100
    );
  } else if (totalSubmissions > 0) {
    submissionRate = 100;
  }

  let inductionReadinessRate = 0;
  if (decisions.length > 0) {
    const passing = decisions.filter(
      (d) => d.decision === "INDUCTED" || d.computedScoreAtDecision >= 75
    ).length;
    inductionReadinessRate = Math.round((passing / decisions.length) * 100);
  } else {
    const gradedSubmissions = await db.submission.findMany({
      where: { ...submissionScope, score: { not: null } },
      select: { score: true, task: { select: { maxScore: true } } },
    });
    if (gradedSubmissions.length > 0) {
      const passing = gradedSubmissions.filter((s) => {
        const max = s.task?.maxScore;
        const pct = max && max > 0 ? (s.score / max) * 100 : s.score;
        return pct >= 75;
      }).length;
      inductionReadinessRate = Math.round((passing / gradedSubmissions.length) * 100);
    }
  }

  return {
    scope,
    recentAttendanceCount,
    attendanceRate,
    totalTasks,
    totalStudents,
    totalSubmissions,
    submissionRate,
    inductionReadinessRate,
  };
};

export const getGlobalAnalytics = getAnalytics;
