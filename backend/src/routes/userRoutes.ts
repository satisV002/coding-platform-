import express, { RequestHandler } from "express";
import {
  migrateUser,
  manageCollegeFaculty,
  getStudentStats,
  getStudentByRollNumber,
  getAllStudentStats,
  searchStudents,
  getMyStats,
} from "../controllers/userController";
import { protect, superadminOnly, facultyOrSuperadmin } from "../middleware/authMiddleware";
import { migrationValidation, facultyManagementValidation } from "../middleware/validationMiddleware";

const router = express.Router();

// Superadmin-only routes
router.post("/migrate", protect, superadminOnly, migrationValidation, migrateUser as RequestHandler);
router.post("/faculty", protect, facultyOrSuperadmin, facultyManagementValidation, manageCollegeFaculty as RequestHandler);

// Faculty or Superadmin routes
router.get("/stats", protect, facultyOrSuperadmin, getStudentStats as RequestHandler);
router.get("/student", protect, facultyOrSuperadmin, getStudentByRollNumber as RequestHandler);

// Superadmin-only route
router.get("/all-stats", protect, superadminOnly, getAllStudentStats as RequestHandler);

// Faculty or Superadmin route for searching students
router.get("/search", protect, facultyOrSuperadmin, searchStudents as RequestHandler);

// Student-only route
router.get("/my-stats", protect, getMyStats as RequestHandler);

export default router;