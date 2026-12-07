import * as userService from "./user.service.js";
import { logActivity } from "../audit/activity.service.js";

const VALID_ROLES = [
  "SUPER_ADMIN",
  "DIVISION_ADMIN",
  "DIVISION_MEMBER",
  "INSTRUCTOR",
  "STUDENT",
  "GUEST",
];
const VALID_SCOPES = ["GLOBAL", "DIVISION", "BOOTCAMP"];

export const normalizeRole = (roleInput) => {
  const r = String(roleInput || "").trim().toUpperCase();
  if (r === "SUPER" || r === "SUPERADMIN" || r === "SUPER_ADMIN" || r === "SUPER-ADMIN" || r === "SUPER ADMIN") {
    return "SUPER_ADMIN";
  }
  if (r === "ADMIN" || r === "DIVISION ADMIN" || r === "DIVISION_ADMIN" || r === "DIVISION-ADMIN") {
    return "DIVISION_ADMIN";
  }
  if (r === "DIVISION MEMBER" || r === "DIVISION_MEMBER" || r === "DIVISION-MEMBER") {
    return "DIVISION_MEMBER";
  }
  return VALID_ROLES.includes(r) ? r : null;
};

export const normalizeRoles = (rolesInput) => {
  if (!rolesInput) return ["GUEST"];
  const inputs = Array.isArray(rolesInput) ? rolesInput : [rolesInput];
  const normalized = inputs.map(normalizeRole).filter(Boolean);
  return normalized.length > 0 ? [...new Set(normalized)] : ["GUEST"];
};

export const normalizeRoleAssignments = (assignmentsInput) => {
  if (!Array.isArray(assignmentsInput) || assignmentsInput.length === 0) {
    const err = new Error("At least one role assignment is required");
    err.statusCode = 400;
    throw err;
  }

  const seen = new Set();
  const normalized = [];

  for (const item of assignmentsInput) {
    const role = normalizeRole(item?.role);
    if (!role) {
      const err = new Error(`Invalid role: ${item?.role}`);
      err.statusCode = 400;
      throw err;
    }

    let scopeType = item?.scopeType ? String(item.scopeType).trim().toUpperCase() : null;
    let scopeId = item?.scopeId ? String(item.scopeId).trim() : null;

    if (role === "SUPER_ADMIN" || role === "GUEST") {
      scopeType = "GLOBAL";
      scopeId = null;
    } else if (role === "DIVISION_ADMIN" || role === "DIVISION_MEMBER") {
      if (scopeType && scopeType !== "DIVISION") {
        const err = new Error(`${role} must use DIVISION scope`);
        err.statusCode = 400;
        throw err;
      }
      scopeType = "DIVISION";
      if (!scopeId) {
        const err = new Error(`${role} requires a target division (scopeId)`);
        err.statusCode = 400;
        throw err;
      }
    } else if (role === "INSTRUCTOR" || role === "STUDENT") {
      if (scopeType && scopeType !== "BOOTCAMP") {
        const err = new Error(`${role} must use BOOTCAMP scope`);
        err.statusCode = 400;
        throw err;
      }
      scopeType = "BOOTCAMP";
      if (!scopeId) {
        const err = new Error(`${role} requires a target bootcamp (scopeId)`);
        err.statusCode = 400;
        throw err;
      }
    }

    if (!VALID_SCOPES.includes(scopeType)) {
      const err = new Error(`Invalid scopeType: ${scopeType}`);
      err.statusCode = 400;
      throw err;
    }

    const dedupeKey = `${role}:${scopeType}:${scopeId || ""}`;
    if (!seen.has(dedupeKey)) {
      seen.add(dedupeKey);
      normalized.push({ role, scopeType, scopeId });
    }
  }

  return normalized;
};

/**
 * @desc    Create a new user
 * @route   POST /api/users
 * @access  Private (Admin)
 */
export const createUser = async (req, res, next) => {
  try {
    const creatorRoles = req.user && req.user.roles ? req.user.roles.map(r => normalizeRole(r)).filter(Boolean) : [];
    const activeRole = req.headers?.["x-active-role"] ? normalizeRole(req.headers["x-active-role"]) : null;
    const requestedRoles = normalizeRoles(req.body.roles || req.body.role);

    const isSuperAdmin = creatorRoles.includes("SUPER_ADMIN") && (!activeRole || activeRole === "SUPER_ADMIN");
    const isAdmin = creatorRoles.includes("DIVISION_ADMIN");

    if (isSuperAdmin) {
      // Super admin can create anyone
    } else if (isAdmin) {
      if (requestedRoles.some(r => ["DIVISION_ADMIN", "SUPER_ADMIN"].includes(r))) {
        const error = new Error("Admin may only create users with role `INSTRUCTOR`, `STUDENT`, or `GUEST`.");
        error.statusCode = 403;
        throw error;
      }
    } else {
      const error = new Error("Insufficient permissions to create users.");
      error.statusCode = 403;
      throw error;
    }

    const payload = { ...req.body, roles: requestedRoles };
    if (req.body.roleAssignments) {
      payload.roleAssignments = normalizeRoleAssignments(req.body.roleAssignments);
    }
    delete payload.role;

    const user = await userService.createUser(payload, {
      actor: {
        user: req.user,
        activeRole: req.headers?.["x-active-role"],
      },
    });

    await logActivity({
      actorId: req.user?.id || req.user?.userId,
      action: "USER_CREATED",
      targetType: "USER",
      targetId: user?.id || "unknown",
      metadata: { email: user?.email, roles: user?.roles },
    });

    res.status(201).json({
      success: true,
      message: "User created successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all users
 * @route   GET /api/users
 * @access  Private (Admin)
 */
export const getAllUsers = async (req, res, next) => {
  try {
    const filters = {};
    if (req.query.role) {
      const normalized = normalizeRole(req.query.role);
      if (normalized) filters.role = normalized;
    }
    if (req.query.status) filters.status = req.query.status;

    const users = await userService.getAllUsers(filters, {
      actor: {
        user: req.user,
        activeRole: req.headers?.["x-active-role"],
      },
    });

    res.status(200).json({
      success: true,
      count: users.length,
      data: users,
    });
  } catch (error) {
    next(error);
  }
};

export const getUserById = async (req, res, next) => {
  try {
    const user = await userService.getUserById(req.params.id, {
      actor: {
        user: req.user,
        activeRole: req.headers?.["x-active-role"],
      },
    });

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update user details and/or scoped role assignments
 * @route   PUT /api/users/:id
 * @access  Private (Admin)
 */
export const updateUser = async (req, res, next) => {
  try {
    const updaterRoles = req.user && req.user.roles ? req.user.roles.map(r => normalizeRole(r)).filter(Boolean) : [];
    const activeRole = req.headers?.["x-active-role"] ? normalizeRole(req.headers["x-active-role"]) : null;
    const isSuperAdmin = updaterRoles.includes("SUPER_ADMIN") && (!activeRole || activeRole === "SUPER_ADMIN");

    const updateData = { ...req.body };

    if (updateData.roleAssignments !== undefined) {
      const normalizedAssignments = normalizeRoleAssignments(updateData.roleAssignments);

      if (!isSuperAdmin && normalizedAssignments.some(a => ["DIVISION_ADMIN", "SUPER_ADMIN"].includes(a.role))) {
        const error = new Error("Insufficient permissions to assign administrative roles");
        error.statusCode = 403;
        throw error;
      }

      updateData.roleAssignments = normalizedAssignments;
      delete updateData.roles;
      delete updateData.role;
    } else if (updateData.roles || updateData.role) {
      const normalized = normalizeRoles(updateData.roles || updateData.role);

      if (!isSuperAdmin && normalized.some(r => ["DIVISION_ADMIN", "SUPER_ADMIN"].includes(r))) {
        const error = new Error("Insufficient permissions to assign administrative roles");
        error.statusCode = 403;
        throw error;
      }

      updateData.roles = normalized;
      delete updateData.role;
    }

    const user = await userService.updateUser(req.params.id, updateData, {
      actor: {
        user: req.user,
        activeRole: req.headers?.["x-active-role"],
      },
    });

    await logActivity({
      actorId: req.user?.id || req.user?.userId,
      action: "USER_UPDATED",
      targetType: "USER",
      targetId: user?.id || req.params.id,
      metadata: {
        roles: user?.roles,
        roleAssignments: updateData.roleAssignments,
      },
    });

    res.status(200).json({
      success: true,
      message: "User updated successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};


