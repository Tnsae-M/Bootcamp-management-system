import { login, myUser, updateMe, refresh, getSession, logout, register,verifyEmailController,forgotPasswordController,
    resetPasswordController, changePasswordController, adminResetPasswordController, resendVerification
 } from "./auth.controller.js";
import { Router } from "express";
import { authRateLimiter } from "../../middleware/rateLimiter.middleware.js";
import { authGuard, roleGuard } from "../../middleware/role.guard.js";
import { validate } from "../../middleware/validate.middleware.js";
import { registerValidation, loginValidation } from "./auth.validation.js";

const router = Router();
//, roleGuard("admin")
router.post("/register", registerValidation, validate, register);
router.get("/me", authGuard, myUser);
router.put("/me", authGuard, updateMe);
router.patch("/me", authGuard, updateMe);
router.get("/session", getSession);
router.post("/login", loginValidation, validate, login);
router.post("/refresh", refresh);
router.post("/logout", logout);
// router.post("/forgot-password", forgotPasswordController);
// router.post("/reset-password/:token", resetPasswordController);
// router.get("/verify/:token", verifyEmailController);


router.get("/verify-email/:token", verifyEmailController);

router.post("/resend-verification", authRateLimiter("forgotPassword"), resendVerification);

router.post(
  "/forgot-password",
  authRateLimiter("forgotPassword"),
  forgotPasswordController
);

router.post("/reset-password/:token", resetPasswordController);

// Profile Password Management
router.put("/change-password", authGuard, changePasswordController);

// Admin-Mediated Reset
router.put("/admin/reset-password/:userId", authGuard, roleGuard(["SUPER_ADMIN", "DIVISION_ADMIN", "ADMIN"]), adminResetPasswordController);

export default router;
