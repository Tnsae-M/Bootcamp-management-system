import { Router } from "express";
import fs from "fs";
import path from "path";
import multer from "multer";
import {
  getResources,
  getResourcesByBootcamp,
  getResourcesBySession,
  uploadResource,
  downloadResource,
} from "./resource.controller.js";
import { authGuard } from "../../middleware/role.guard.js";
import { scopeGuard } from "../../middleware/scope.guard.js";
import prisma from "../../config/prisma.js";

const uploadsDir = path.resolve("uploads");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(uploadsDir, { recursive: true });
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});

const upload = multer({ storage });

const resolveResourceBootcampId = async (req) => {
  if (req.body?.bootcampId) return req.body.bootcampId;
  const sessionId = req.params?.sessionId || req.body?.sessionId;
  if (sessionId) {
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      select: { bootcampId: true },
    });
    return session?.bootcampId || null;
  }
  return null;
};

const router = Router();

router.get("/", authGuard, getResources);
router.get("/bootcamp/:bootcampId", authGuard, getResourcesByBootcamp);
router.get("/session/:sessionId", authGuard, getResourcesBySession);

router.post(
  "/",
  authGuard,
  upload.single("file"),
  scopeGuard({
    requiredRole: "INSTRUCTOR",
    scopeType: "BOOTCAMP",
    resolveScopeId: resolveResourceBootcampId,
  }),
  uploadResource
);

router.post(
  "/session/:sessionId",
  authGuard,
  upload.single("file"),
  scopeGuard({
    requiredRole: "INSTRUCTOR",
    scopeType: "BOOTCAMP",
    resolveScopeId: resolveResourceBootcampId,
  }),
  uploadResource
);

router.get("/:id/download", authGuard, downloadResource);

export default router;
