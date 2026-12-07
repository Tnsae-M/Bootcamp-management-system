import * as bootcampService from "./bootcamp.service.js";
import { logActivity } from "../audit/activity.service.js";

export const createBootcamp = async (req, res, next) => {
  try {
    const { divisionId, startDate, endDate, ...payload } = req.body;
    const adminId = req.user.id || req.user.userId;
    const bootcamp = await bootcampService.createBootcamp(
      divisionId || req.params.divisionId,
      payload,
      startDate,
      endDate,
      adminId
    );
    await logActivity({
      actorId: adminId,
      action: "BOOTCAMP_CREATED",
      targetType: "BOOTCAMP",
      targetId: bootcamp?.id || "unknown",
      metadata: { title: bootcamp?.title, divisionId: bootcamp?.divisionId },
    });
    return res.status(201).json({
      success: true,
      message: "Bootcamp created successfully",
      data: bootcamp,
    });
  } catch (error) {
    return next(error);
  }
};

export const getBootcamps = async (req, res, next) => {
  try {
    const filters = {};
    if (req.query.status) filters.status = req.query.status;
    if (req.query.divisionId) filters.divisionId = req.query.divisionId;

    const scope = req.query.scope;
    if (scope === "managed" && !req.user) {
      const err = new Error("Authentication required");
      err.status = 401;
      return next(err);
    }

    const bootcamps = await bootcampService.getBootcamps(filters, {
      scope,
      user: req.user,
      activeRole: req.headers?.["x-active-role"],
    });
    return res.status(200).json({
      success: true,
      data: bootcamps,
    });
  } catch (error) {
    return next(error);
  }
};

export const getBootcampById = async (req, res, next) => {
  try {
    const bootcamp = await bootcampService.getBootcampById(req.params.id);
    return res.status(200).json({
      success: true,
      data: bootcamp,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateBootcamp = async (req, res, next) => {
  try {
    const updated = await bootcampService.updateBootcamp(req.params.id, req.body);
    await logActivity({
      actorId: req.user?.id || req.user?.userId,
      action: "BOOTCAMP_UPDATED",
      targetType: "BOOTCAMP",
      targetId: req.params.id,
      metadata: { title: updated?.title },
    });
    return res.status(200).json({
      success: true,
      message: "Bootcamp updated successfully",
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteBootcamp = async (req, res, next) => {
  try {
    const result = await bootcampService.deleteBootcamp(req.params.id);
    await logActivity({
      actorId: req.user?.id || req.user?.userId,
      action: result.deleted ? "BOOTCAMP_DELETED" : "BOOTCAMP_ARCHIVED",
      targetType: "BOOTCAMP",
      targetId: req.params.id,
    });
    return res.status(200).json({
      success: true,
      message: result.deleted ? "Bootcamp deleted successfully" : "Bootcamp archived successfully",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const updated = await bootcampService.updateBootcampStatus(req.params.id, status);
    await logActivity({
      actorId: req.user?.id || req.user?.userId,
      action: "BOOTCAMP_STATUS_CHANGED",
      targetType: "BOOTCAMP",
      targetId: req.params.id,
      metadata: { status },
    });
    return res.status(200).json({
      success: true,
      message: `Bootcamp transitioned to ${status}`,
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateWeights = async (req, res, next) => {
  try {
    const updated = await bootcampService.updateWeights(req.params.id, req.body);
    return res.status(200).json({
      success: true,
      message: "Scoring weights updated successfully",
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
};

export const getBootcampsByDivision = async (req, res, next) => {
  try {
    const { divisionId } = req.params;
    const bootcamps = await bootcampService.getBootcamps({ divisionId });
    return res.status(200).json({
      success: true,
      data: bootcamps,
    });
  } catch (error) {
    return next(error);
  }
};

const LEGACY_STATUS_TO_DECISION = {
  STUDENT: "ACCEPT",
  APPLICANT_REJECTED: "REJECT",
};

/**
 * Normalizes canonical `{ enrollmentId, decision, reason }` and legacy
 * `{ enrollmentId, status, note }` screening payloads.
 */
export const normalizeScreenPayload = (body = {}) => {
  const { enrollmentId, decision, status, reason, note } = body;
  const normalizedStatus = status ? String(status).trim().toUpperCase() : "";
  const normalizedDecision =
    decision ?? LEGACY_STATUS_TO_DECISION[normalizedStatus];

  return {
    enrollmentId,
    decision: normalizedDecision,
    reason: reason ?? note,
  };
};

export const screenApplicant = async (req, res, next) => {
  try {
    const { enrollmentId, decision, reason } = normalizeScreenPayload(req.body);
    const adminId = req.user.id || req.user.userId;
    const result = await bootcampService.screenApplicantAction(
      enrollmentId,
      decision,
      adminId,
      reason,
      { bootcampId: req.params.id }
    );
    await logActivity({
      actorId: adminId,
      action: "APPLICANT_SCREENED",
      targetType: "ENROLLMENT",
      targetId: enrollmentId || "unknown",
      metadata: { bootcampId: req.params.id, decision, ...(reason ? { reason } : {}) },
    });
    return res.status(200).json({
      success: true,
      message: `Applicant screening complete: ${decision}`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
