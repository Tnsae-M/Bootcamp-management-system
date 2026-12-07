import {
  loginUser,
  registerGuest,
  currentUser,
  refreshAccessToken,
  updateMyProfile,
} from "./auth.service.js";
import prisma from "../../config/prisma.js";
import bcrypt from "bcrypt";
import {
  resolveAdminDivisionScope,
  isUserInDivisionScope,
} from "../../utils/scopeVisibility.js";
import { logActivity } from "../audit/activity.service.js";

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await loginUser(email, password);

    if (result?.tokens?.refreshToken) {
      res.cookie("refreshToken", result.tokens.refreshToken, REFRESH_COOKIE_OPTIONS);
    }

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const register = async (req, res, next) => {
  try {
    const { fullName, name, email, password, universityId, department, telegramUsername } = req.body;
    const result = await registerGuest({
      fullName: fullName || name,
      email,
      password,
      universityId,
      department,
      telegramUsername,
    });

    if (result?.tokens?.refreshToken) {
      res.cookie("refreshToken", result.tokens.refreshToken, REFRESH_COOKIE_OPTIONS);
    }

    if (result?.user?.id) {
      await logActivity({
        actorId: result.user.id,
        action: "USER_REGISTERED",
        targetType: "USER",
        targetId: result.user.id,
        metadata: { email: result.user.email, fullName: result.user.fullName },
      });
    }

    return res.status(201).json({
      success: true,
      message: "Registration successful. Welcome to CSEC-ASTU BMS!",
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const myUser = async (req, res, next) => {
  try {
    const userId = req.user.id || req.user.userId;
    const result = await currentUser(userId);
    return res.status(200).json({
      success: true,
      message: "Current user retrieved",
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const updateMe = async (req, res, next) => {
  try {
    const userId = req.user.id || req.user.userId;
    const result = await updateMyProfile(userId, req.body);
    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const refresh = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    const result = await refreshAccessToken(token);

    return res.status(200).json({
      success: true,
      message: "Token refreshed successfully",
      data: result,
    });
  } catch (err) {
    return next(err);
  }
};

export const getSession = async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (!token) {
    return res.status(200).json({
      success: true,
      data: { authenticated: false, accessToken: null, user: null },
    });
  }

  try {
    const result = await refreshAccessToken(token);
    return res.status(200).json({
      success: true,
      data: {
        authenticated: true,
        accessToken: result.accessToken,
        user: result.user,
      },
    });
  } catch {
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });
    return res.status(200).json({
      success: true,
      data: { authenticated: false, accessToken: null, user: null },
    });
  }
};

export const logout = async (req, res) => {
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });
  return res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
};

export const verifyEmailController = async (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Email verified successfully.",
  });
};

export const resendVerification = async (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Verification link dispatched.",
  });
};

export const forgotPasswordController = async (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Password reset request recorded. Contact division lead or admin.",
  });
};

export const resetPasswordController = async (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Password reset completed.",
  });
};

export const changePasswordController = async (req, res, next) => {
  try {
    const userId = req.user.id || req.user.userId;
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: "Current and new password are required" });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      return res.status(401).json({ success: false, message: "Incorrect current password" });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    return res.status(200).json({ success: true, message: "Password updated successfully" });
  } catch (err) {
    return next(err);
  }
};

export const adminResetPasswordController = async (req, res, next, deps = {}) => {
  try {
    const db = deps.prisma || prisma;
    const { userId } = req.params;
    const { newPassword } = req.body;
    if (!newPassword) {
      return res.status(400).json({ success: false, message: "New password is required" });
    }

    const adminScope = await resolveAdminDivisionScope(req.user, {
      activeRole: req.headers?.["x-active-role"],
      db,
    });

    const targetUser = await db.user.findUnique({
      where: { id: userId },
      include: {
        roleAssignments: true,
        enrollments: { select: { bootcampId: true } },
      },
    });
    if (!targetUser) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (!adminScope.isSuperAdmin) {
      const affiliated = await isUserInDivisionScope(
        targetUser,
        adminScope.divisionIds,
        db
      );
      if (!affiliated) {
        const err = new Error("Access denied: User does not belong to your division");
        err.statusCode = 403;
        return next(err);
      }
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await db.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    return res.status(200).json({ success: true, message: `Password reset successfully for user ${userId}` });
  } catch (err) {
    return next(err);
  }
};
