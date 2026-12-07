import { Router } from "express";
import {
  apply,
  getBootcampEnrollments,
  getDivisionEnrollments,
  getMyEnrollments,
} from "./enrollment.controller.js";
import { authGuard, roleGuard } from "../../middleware/role.guard.js";
import { scopeGuard } from "../../middleware/scope.guard.js";
import prisma from "../../config/prisma.js";

const router = Router();

// Guest applies to bootcamp
router.post("/apply", authGuard, apply);

// Student views own enrollments
router.get("/me", authGuard, getMyEnrollments);

// Division Admin or Bootcamp Instructor views enrolled students (and admins view applicants)
const requireEnrollmentViewer = async (req, res, next) => {
  try {
    if (!req.user) {
      const error = new Error("Authentication required: missing user");
      error.status = 401;
      return next(error);
    }

    let assignments = req.user.roleAssignments;
    if ((!assignments || assignments.length === 0) && req.user.id) {
      assignments = await prisma.userRoleAssignment.findMany({
        where: { userId: req.user.id },
      });
      req.user.roleAssignments = assignments;
    }
    assignments = assignments || [];

    const isSuperAdmin = assignments.some(
      (a) => a.role === "SUPER_ADMIN" && a.scopeType === "GLOBAL"
    );
    if (isSuperAdmin) return next();

    const bootcamp = await prisma.bootcamp.findUnique({
      where: { id: req.params.id },
      select: { divisionId: true },
    });
    if (!bootcamp) {
      const error = new Error("Bootcamp not found");
      error.status = 404;
      return next(error);
    }

    const isDivisionAdmin = assignments.some(
      (a) =>
        a.role === "DIVISION_ADMIN" &&
        a.scopeType === "DIVISION" &&
        a.scopeId === bootcamp.divisionId
    );
    if (isDivisionAdmin) return next();

    const isInstructor = assignments.some(
      (a) =>
        a.role === "INSTRUCTOR" &&
        a.scopeType === "BOOTCAMP" &&
        a.scopeId === req.params.id
    );
    if (isInstructor) {
      req.instructorRosterOnly = true;
      return next();
    }

    const error = new Error("Access denied: Insufficient scope or permissions");
    error.status = 403;
    return next(error);
  } catch (err) {
    return next(err);
  }
};

router.get("/bootcamp/:id", authGuard, requireEnrollmentViewer, getBootcampEnrollments);

// Division Admin views applicants and enrollments across all bootcamps in their division
router.get(
  "/division/:divisionId",
  authGuard,
  roleGuard(["SUPER_ADMIN", "DIVISION_ADMIN", "ADMIN"]),
  scopeGuard({
    requiredRole: "DIVISION_ADMIN",
    scopeType: "DIVISION",
    resolveScopeId: (req) => req.params.divisionId,
  }),
  getDivisionEnrollments
);

export default router;
