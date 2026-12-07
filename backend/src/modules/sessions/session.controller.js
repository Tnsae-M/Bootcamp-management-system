import * as sessionService from "./session.service.js";
import { logActivity } from "../audit/activity.service.js";

export const propose = async (req, res, next) => {
  try {
    const instructorId = req.user.id || req.user.userId;
    const session = await sessionService.proposeSession({
      ...req.body,
      instructorId,
    });
    await logActivity({
      actorId: instructorId,
      action: "SESSION_PROPOSED",
      targetType: "SESSION",
      targetId: session?.id || "unknown",
      metadata: { bootcampId: req.body?.bootcampId, title: session?.title },
    });
    return res.status(201).json({
      success: true,
      message: "Session proposed successfully. Awaiting Division Admin approval.",
      data: session,
    });
  } catch (error) {
    return next(error);
  }
};

export const approve = async (req, res, next) => {
  try {
    const adminId = req.user.id || req.user.userId;
    const session = await sessionService.approveSession(req.params.id, adminId);
    await logActivity({
      actorId: adminId,
      action: "SESSION_APPROVED",
      targetType: "SESSION",
      targetId: req.params.id,
    });
    return res.status(200).json({
      success: true,
      message: "Session approved successfully",
      data: session,
    });
  } catch (error) {
    return next(error);
  }
};

export const reject = async (req, res, next) => {
  try {
    const adminId = req.user.id || req.user.userId;
    const note = req.body?.rejectionNote ?? req.body?.note;
    const session = await sessionService.rejectSession(req.params.id, adminId, note);
    await logActivity({
      actorId: adminId,
      action: "SESSION_REJECTED",
      targetType: "SESSION",
      targetId: req.params.id,
      metadata: { ...(note ? { rejectionNote: note } : {}) },
    });
    return res.status(200).json({
      success: true,
      message: "Session rejected",
      data: session,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSessions = async (req, res, next) => {
  try {
    const filters = {};
    if (req.query.bootcampId) filters.bootcampId = req.query.bootcampId;
    if (req.query.status) filters.status = req.query.status;

    const sessions = await sessionService.getSessions(filters, {
      user: req.user,
      activeRole: req.headers["x-active-role"],
    });
    return res.status(200).json({
      success: true,
      data: sessions,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSessionById = async (req, res, next) => {
  try {
    const session = await sessionService.getSessionById(req.params.id);
    return res.status(200).json({
      success: true,
      data: session,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSessionsByBootcamp = async (req, res, next) => {
  try {
    const sessions = await sessionService.getSessionsByBootcamp(req.params.bootcampId, {
      user: req.user,
      activeRole: req.headers["x-active-role"],
    });
    return res.status(200).json({
      success: true,
      data: sessions,
    });
  } catch (error) {
    return next(error);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const session = await sessionService.cancelSession(req.params.id);
    await logActivity({
      actorId: req.user?.id || req.user?.userId,
      action: "SESSION_CANCELLED",
      targetType: "SESSION",
      targetId: req.params.id,
    });
    return res.status(200).json({
      success: true,
      message: "Session cancelled",
      data: session,
    });
  } catch (error) {
    return next(error);
  }
};
