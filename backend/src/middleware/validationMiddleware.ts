import { RequestHandler } from 'express';
import { z } from 'zod';
import { createError } from './errorMiddleware';
import { logger } from '../utils/logger';

// Supported languages from kdj309-leetcode-clone
// Updated supported Judge0 language IDs (2025)
const supportedLanguageIds = [
  50, // C (GCC 14.1.0)
  54, // C++ (GCC 14.1.0)
  62, // Java (OpenJDK 17.0.11)
  63, // JavaScript (Node.js 20.17.0)
  70, // Python (3.12.5)
  78, // Kotlin (1.9.24)
  80, // Go (1.22.5)
  90, // Rust (1.78.0)
  91, // TypeScript (5.4.3)
  93, // C++ (GCC 11.2.0)
  94, // Java (OpenJDK 11)
  95, // Python (3.11.2)
  100, // C# (.NET 6.0)
  101, // PHP (8.3.7)
  102, // Node.js (20.17.0)
];


const registerSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email address'),
  collegeName: z.string().min(1, 'College name is required'),
  branch: z.string().min(1, 'Branch is required'),
  rollNumber: z.string().min(1, 'Roll number is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
// New: OTP verification schema
const otpVerificationSchema = z.object({
  email: z.string().email('Invalid email address'),
  otp: z.string().length(6, 'OTP must be 6 digits'),
});

const adminRegisterSchema = z.object({
  token: z.string().min(1, 'Token is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(1, 'Name is required').optional(),
  rollNumber: z.string().min(1, 'Roll number is required').optional(),
  branch: z.string().min(1, 'Branch is required').optional(),
});

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const forgotPasswordSchema = z.object({
  email: z.string().email('Invalid email address'),
});

const resetPasswordSchema = z.object({
  email: z.string().email('Invalid email address'),
  otp: z.string().min(6, 'OTP is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

const adminInvitationSchema = z.object({
  collegeName: z.string().min(1, 'College name is required'),
  uniqueCode: z.string().min(1, 'Unique code is required'),
});

const collegeSchema = z.object({
  name: z.string().min(1, 'College name is required'),
});

const hackathonSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional(),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
});

const problemSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  testCases: z
    .array(z.object({ input: z.string().min(1, 'Input required'), output: z.string().min(1, 'Output required') }))
    .min(1, 'At least one test case required')
    .max(10, 'Maximum 10 test cases allowed'),
});

const problemSubmissionSchema = z.object({
  code: z.string().min(1, 'Code is required'),
  language: z.number().int().min(1).max(200), // allow future Judge0 IDs
});

const quizSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  questions: z
    .array(
      z.object({
        text: z.string().min(1, 'Question text is required'),
        options: z.array(z.string().min(1, 'Option cannot be empty')).min(2, 'At least two options required'),
        correct: z.number().int().min(0, 'Correct option index must be non-negative'),
        type: z.enum(['aptitude', 'reasoning', 'verbal']),
      })
    )
    .optional(),
});

const weeklyTestSchema = z.object({
  weekNumber: z.number().int().min(1, 'Week number must be a positive integer').optional(),
  title: z.string().min(1, 'Title is required'),
  questions: z
    .array(
      z.object({
        text: z.string().min(1, 'Question text is required'),
        options: z.array(z.string().min(1, 'Option cannot be empty')).min(2, 'At least two options required'),
        correct: z.number().int().min(0, 'Correct option index must be non-negative'),
      })
    )
    .optional(),
  questionsModel: z.enum(['Problem', 'Quiz']).optional(),
  deadline: z.string().min(1, 'Deadline is required').optional(),
  timeLimit: z.number().int().min(1, 'Time limit must be a positive integer').optional(),
  branchSpecific: z
    .record(z.string(), z.array(z.string().min(1, 'Question ID is required')))
    .optional(),
  maxScore: z.number().int().min(1, 'Max score must be a positive integer').optional(),
});

const interviewSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  questions: z
    .array(
      z.object({
        text: z.string().min(1, 'Question text is required'),
        options: z.array(z.string().min(1, 'Option cannot be empty')).min(2, 'At least two options required'),
        correct: z.number().int().min(0, 'Correct option index must be non-negative'),
      })
    )
    .optional(),
});

const migrationSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  collegeName: z.string().min(1, 'College name is required'),
  accessKey: z.string().min(1, 'Access key is required'),
});

const facultyManagementSchema = z.object({
  collegeId: z.string().min(1, 'College ID is required'),
  userId: z.string().min(1, 'User ID is required'),
  action: z.enum(['add', 'remove']),
});

const validate =
  (schema: z.ZodSchema): RequestHandler =>
  async (req, res, next) => {
    try {
      await schema.parseAsync(req.body);
      next();
    } catch (error) {
      logger.warn(`Validation failed, IP=${req.ip}, Error=${(error as Error).message}`);
      next(createError(400, (error as Error).message));
    }
  };

export const registerValidation = validate(registerSchema);
export const otpVerificationValidation = validate(otpVerificationSchema);
export const adminRegisterValidation = validate(adminRegisterSchema);
export const loginValidation = validate(loginSchema);
export const forgotPasswordValidation = validate(forgotPasswordSchema);
export const resetPasswordValidation = validate(resetPasswordSchema);
export const adminInvitationValidation = validate(adminInvitationSchema);
export const collegeValidation = validate(collegeSchema);
export const hackathonValidation = validate(hackathonSchema);
export const problemValidation = validate(problemSchema);
export const problemSubmissionValidation = validate(problemSubmissionSchema);
export const quizValidation = validate(quizSchema);
export const weeklyTestValidation = validate(weeklyTestSchema);
export const interviewValidation = validate(interviewSchema);
export const migrationValidation = validate(migrationSchema);
export const facultyManagementValidation = validate(facultyManagementSchema);