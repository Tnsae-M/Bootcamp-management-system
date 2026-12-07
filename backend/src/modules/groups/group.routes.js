import { Router } from "express";
import {
  createGroup,
  updateGroup,
  getGroupsByBootcamp,
  assignLeader,
  addMember,
  removeMember,
} from "./group.controller.js";
import { authGuard } from "../../middleware/role.guard.js";
import { resolveVisibleBootcampIds } from "../../utils/scopeVisibility.js";

const router = Router();

const requireBootcampVisibility = async (req, res, next) => {
  try {
    const allowedBootcampIds = await resolveVisibleBootcampIds(req.user, {
      activeRole: req.headers?.["x-active-role"] || null,
    });
    if (
      allowedBootcampIds !== null &&
      !allowedBootcampIds.includes(req.params.bootcampId)
    ) {
      const error = new Error(
        "Access denied: You do not have access to groups in this bootcamp"
      );
      error.status = 403;
      return next(error);
    }
    return next();
  } catch (err) {
    return next(err);
  }
};

// Student creates group in bootcamp
router.post("/", authGuard, createGroup);

// View groups in bootcamp
router.get(
  "/bootcamp/:bootcampId",
  authGuard,
  requireBootcampVisibility,
  getGroupsByBootcamp
);

// Update group details
router.put("/:id", authGuard, updateGroup);

// Assign or transfer group leader
router.put("/:id/leader", authGuard, assignLeader);

// Add member to group
router.post("/:id/members", authGuard, addMember);

// Remove member from group
router.delete("/:id/members/:userId", authGuard, removeMember);

export default router;
