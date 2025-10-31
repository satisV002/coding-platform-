import express, { RequestHandler } from "express";
import {
  register,
  login,
  generateAdminInvitation,
  forgotPassword,
  resetPassword,
  logout,
  registerAdmin,
  verifyOTP,
} from "../controllers/authcontrollers";
import {
  registerValidation,
  loginValidation,
  adminInvitationValidation,
  forgotPasswordValidation,
  resetPasswordValidation,
  adminRegisterValidation,
  otpVerificationValidation,
} from "../middleware/validationMiddleware";
import { protect, superadminOnly } from "../middleware/authMiddleware";

const router = express.Router();

router.post("/register", registerValidation, register as RequestHandler);
router.post("/verify-otp", otpVerificationValidation, verifyOTP as RequestHandler); // New
router.post("/register-admin", adminRegisterValidation, registerAdmin as RequestHandler);
router.post("/login", loginValidation, login as RequestHandler);
router.post("/admin-invitation", protect, superadminOnly, adminInvitationValidation, generateAdminInvitation as RequestHandler);
router.post("/forgot-password", forgotPasswordValidation, forgotPassword as RequestHandler);
router.post("/reset-password", resetPasswordValidation, resetPassword as RequestHandler);
router.post("/logout", logout as RequestHandler);

export default router;