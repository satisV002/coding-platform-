import express, { RequestHandler } from "express";
import {
  createInterview,
  updateInterview,
  deleteInterview,
  getInterviews,
  submitInterview,
} from "../controllers/interviewControllers";
import { protect, superadminOnly } from "../middleware/authMiddleware";
import { interviewValidation } from "../middleware/validationMiddleware";

const router = express.Router();

router.post(
  "/",
  protect,
  superadminOnly,
  interviewValidation,
  createInterview as RequestHandler
);

router.put(
  "/:interviewId",
  protect,
  superadminOnly,
  interviewValidation,
  updateInterview as RequestHandler
);

router.delete(
  "/:interviewId",
  protect,
  superadminOnly,
  deleteInterview as RequestHandler
);

router.get("/", protect, getInterviews as RequestHandler);

router.post(
  "/:interviewId/submit",
  protect,
  submitInterview as RequestHandler
);

export default router;