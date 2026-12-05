import { Router } from "express";
import {
  createBootcamp,
  getBootcamps,
  getBootcampById,
  updateBootcamp,
  deleteBootcamp,
  updateStatus,
  updateWeights,
  screenApplicant,
} from "./bootcamp.controller.js";
import { authGuard, optionalAuth } from "../../middleware/role.guard.js";
import { scopeGuard } from "../../middleware/scope.guard.js";
import prisma from "../../config/prisma.js";

const router = Router();

// Public: Guests can browse open bootcamps; managed scope requires authentication
router.get(
  "/",
  (req, res, next) => {
    if (req.query?.scope === "managed") {
      return authGuard(req, res, next);
    }
    return optionalAuth(req, res, next);
  },
  getBootcamps
);
router.get("/:id", getBootcampById);

// Create bootcamp: Requires DIVISION_ADMIN for target division
router.post(
  "/",
  authGuard,
  scopeGuard({
    requiredRole: "DIVISION_ADMIN",
    scopeType: "DIVISION",
    resolveScopeId: (req) => req.body.divisionId,
  }),
  createBootcamp
);

// Update bootcamp details: Requires DIVISION_ADMIN for bootcamp's division
router.put(
  "/:id",
  authGuard,
  scopeGuard({
    requiredRole: "DIVISION_ADMIN",
    scopeType: "DIVISION",
    resolveScopeId: async (req) => {
      const bc = await prisma.bootcamp.findUnique({
        where: { id: req.params.id },
        select: { divisionId: true },
      });
      return bc?.divisionId;
    },
  }),
  updateBootcamp
);

// Delete or archive bootcamp: Requires DIVISION_ADMIN for bootcamp's division
router.delete(
  "/:id",
  authGuard,
  scopeGuard({
    requiredRole: "DIVISION_ADMIN",
    scopeType: "DIVISION",
    resolveScopeId: async (req) => {
      const bc = await prisma.bootcamp.findUnique({
        where: { id: req.params.id },
        select: { divisionId: true },
      });
      return bc?.divisionId;
    },
  }),
  deleteBootcamp
);

// Status transition: Requires DIVISION_ADMIN for bootcamp's division
router.put(
  "/:id/status",
  authGuard,
  scopeGuard({
    requiredRole: "DIVISION_ADMIN",
    scopeType: "DIVISION",
    resolveScopeId: async (req) => {
      const bc = await prisma.bootcamp.findUnique({
        where: { id: req.params.id },
        select: { divisionId: true },
      });
      return bc?.divisionId;
    },
  }),
  updateStatus
);

// Weights update: Requires DIVISION_ADMIN
router.put(
  "/:id/weights",
  authGuard,
  scopeGuard({
    requiredRole: "DIVISION_ADMIN",
    scopeType: "DIVISION",
    resolveScopeId: async (req) => {
      const bc = await prisma.bootcamp.findUnique({
        where: { id: req.params.id },
        select: { divisionId: true },
      });
      return bc?.divisionId;
    },
  }),
  updateWeights
);

// Screening applicant: Requires DIVISION_ADMIN
router.post(
  "/:id/screen",
  authGuard,
  scopeGuard({
    requiredRole: "DIVISION_ADMIN",
    scopeType: "DIVISION",
    resolveScopeId: async (req) => {
      const bc = await prisma.bootcamp.findUnique({
        where: { id: req.params.id },
        select: { divisionId: true },
      });
      return bc?.divisionId;
    },
  }),
  screenApplicant
);

export default router;
