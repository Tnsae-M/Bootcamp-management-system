import prisma from "../../config/prisma.js";
import bcrypt from "bcrypt";
import { sanitizeUser } from "./user.sanitize.js";

const buildError = (msg, statusCode = 400) => {
  const err = new Error(msg);
  err.statusCode = statusCode;
  return err;
};

const formatUser = (user) => {
  const roleAssignments = user.roleAssignments || [];
  const roles = Array.from(new Set(roleAssignments.map((a) => a.role)));
  const sanitized = sanitizeUser({
    ...user,
    _id: user.id,
    name: user.fullName,
    roles,
  });

  return {
    ...sanitized,
    id: user.id,
    fullName: user.fullName,
    universityId: user.universityId,
    department: user.department,
    telegramUsername: user.telegramUsername,
    roleAssignments,
  };
};

const validateScopeTargets = async (db, assignments) => {
  const divisionIds = [
    ...new Set(assignments.filter((a) => a.scopeType === "DIVISION" && a.scopeId).map((a) => a.scopeId)),
  ];
  const bootcampIds = [
    ...new Set(assignments.filter((a) => a.scopeType === "BOOTCAMP" && a.scopeId).map((a) => a.scopeId)),
  ];

  if (divisionIds.length > 0) {
    const foundDivs = await db.division.findMany({
      where: { id: { in: divisionIds } },
      select: { id: true },
    });
    if (foundDivs.length !== divisionIds.length) {
      throw buildError("One or more target divisions do not exist", 404);
    }
  }

  if (bootcampIds.length > 0) {
    const foundBcs = await db.bootcamp.findMany({
      where: { id: { in: bootcampIds } },
      select: { id: true },
    });
    if (foundBcs.length !== bootcampIds.length) {
      throw buildError("One or more target bootcamps do not exist", 404);
    }
  }
};

export const createUser = async (userData, deps = {}) => {
  const db = deps.prisma || prisma;
  const email = (userData.email || "").toLowerCase().trim();
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    throw buildError("Email already exists", 409);
  }

  const passwordHash = await bcrypt.hash(userData.password || "Password123!", 10);
  const assignments =
    userData.roleAssignments && userData.roleAssignments.length > 0
      ? userData.roleAssignments
      : (userData.roles || (userData.role ? [userData.role] : ["GUEST"])).map((r) => ({
          role: r === "SUPER ADMIN" ? "SUPER_ADMIN" : r,
          scopeType: "GLOBAL",
          scopeId: null,
        }));

  await validateScopeTargets(db, assignments);

  const user = await db.user.create({
    data: {
      fullName: userData.fullName || userData.name || "Unnamed User",
      email,
      passwordHash,
      department: userData.department || null,
      universityId: userData.universityId || null,
      telegramUsername: userData.telegramUsername || null,
      isEmailVerified: true,
      roleAssignments: {
        create: assignments.map((a) => ({
          role: a.role,
          scopeType: a.scopeType,
          scopeId: a.scopeId || null,
        })),
      },
    },
    include: { roleAssignments: true },
  });

  return formatUser(user);
};

export const getAllUsers = async (filter = {}, deps = {}) => {
  const db = deps.prisma || prisma;
  const where = {};
  if (filter.role) {
    where.roleAssignments = {
      some: { role: filter.role },
    };
  }

  const users = await db.user.findMany({
    where,
    include: { roleAssignments: true },
    orderBy: { createdAt: "desc" },
  });

  return users.map(formatUser);
};

export const getUserById = async (userId, deps = {}) => {
  const db = deps.prisma || prisma;
  const user = await db.user.findUnique({
    where: { id: userId },
    include: { roleAssignments: true },
  });

  if (!user) {
    throw buildError("User not found", 404);
  }

  return formatUser(user);
};

export const updateUser = async (userId, updateData, deps = {}) => {
  const db = deps.prisma || prisma;
  const existing = await db.user.findUnique({
    where: { id: userId },
    include: { roleAssignments: true },
  });

  if (!existing) {
    throw buildError("User not found", 404);
  }

  const data = {};
  if (updateData.name || updateData.fullName) data.fullName = updateData.name || updateData.fullName;
  if (updateData.department !== undefined) data.department = updateData.department;
  if (updateData.universityId !== undefined) data.universityId = updateData.universityId;
  if (updateData.telegramUsername !== undefined) data.telegramUsername = updateData.telegramUsername;

  let nextAssignments = null;
  if (Array.isArray(updateData.roleAssignments)) {
    nextAssignments = updateData.roleAssignments.map((a) => ({
      role: a.role,
      scopeType: a.scopeType,
      scopeId: a.scopeId || null,
    }));
  } else if (Array.isArray(updateData.roles) && updateData.roles.length > 0) {
    nextAssignments = updateData.roles.map((r) => {
      const normalizedRole = r === "SUPER ADMIN" ? "SUPER_ADMIN" : r;
      const existingMatch = existing.roleAssignments.find((a) => a.role === normalizedRole);
      return {
        role: normalizedRole,
        scopeType: existingMatch ? existingMatch.scopeType : "GLOBAL",
        scopeId: existingMatch ? existingMatch.scopeId : null,
      };
    });
  }

  if (nextAssignments) {
    await validateScopeTargets(db, nextAssignments);
    data.roleAssignments = {
      deleteMany: {},
      create: nextAssignments,
    };
  }

  const user = await db.user.update({
    where: { id: userId },
    data,
    include: { roleAssignments: true },
  });

  return formatUser(user);
};

export const deleteUser = async (userId, deps = {}) => {
  const db = deps.prisma || prisma;
  const user = await db.user.delete({
    where: { id: userId },
    include: { roleAssignments: true },
  });

  return formatUser(user);
};
