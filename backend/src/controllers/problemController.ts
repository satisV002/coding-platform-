import { ObjectId } from "mongodb";
import { ProblemModel } from "../models";
import { createError } from "../middleware/errorMiddleware";
import { logger } from "../utils/logger";
import asyncHandler from "../utils/requestHandler";
import { ApiResponse, AuthRequestHandler, Problem, ProblemPayload } from "../types";
import { submitBatch, pollResults } from "../config/judge0";

// ---------------- CREATE ----------------
export const createProblem: AuthRequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { title, description, difficulty, testCases } = req.body as ProblemPayload;

  const problem = new ProblemModel({
    title,
    description,
    difficulty,
    testCases,
    createdAt: new Date(),
    completedBy: [],
  });

  await problem.save();

  res.status(201).json({
    success: true,
    data: problem,
    message: "Problem created successfully",
  } as ApiResponse<Problem>);
});

// ---------------- UPDATE ----------------
export const updateProblem: AuthRequestHandler<{ problemId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { problemId } = req.params;
  const payload = req.body as Partial<ProblemPayload>;

  const problem = await ProblemModel.findByIdAndUpdate(
    new ObjectId(problemId),
    { ...payload, updatedAt: new Date() },
    { new: true }
  );

  if (!problem) {
    return next(createError(404, "Problem not found"));
  }

  res.status(200).json({
    success: true,
    data: problem,
    message: "Problem updated successfully",
  } as ApiResponse<Problem>);
});

// ---------------- DELETE ----------------
export const deleteProblem: AuthRequestHandler<{ problemId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { problemId } = req.params;

  const problem = await ProblemModel.findByIdAndDelete(new ObjectId(problemId));

  if (!problem) {
    return next(createError(404, "Problem not found"));
  }

  res.status(200).json({
    success: true,
    message: "Problem deleted successfully",
  } as ApiResponse<void>);
});

// ---------------- GET ----------------
export const getProblems: AuthRequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    return next(createError(401, "Not authenticated"));
  }

  const { id, title } = req.query as { id?: string; title?: string };

  let query: any = {};
  if (id) query._id = new ObjectId(id);
  if (title) query.title = { $regex: title, $options: "i" };

  const problems = await ProblemModel.find(query).lean();

  const data = problems.map((p: any) => ({
    ...p,
    completed: p.completedBy && p.completedBy.some((u: ObjectId) => u.equals(req.user!._id)),
  }));

  res.status(200).json({
    success: true,
    data,
    message: "Problems retrieved successfully",
  } as ApiResponse<any[]>);
});

// ---------------- SUBMIT ----------------
export const submitProblem: AuthRequestHandler<{ problemId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    logger.warn(`No user in submitProblem, IP=${req.ip}`);
    return next(createError(401, "Not authenticated"));
  }

  const { problemId } = req.params;
  const { code, language } = req.body;

  if (!code || !language) {
    return next(createError(400, "Code and language are required"));
  }

  const problem = await ProblemModel.findById(new ObjectId(problemId));
  if (!problem) {
    return next(createError(404, "Problem not found"));
  }

  if (!problem.testCases || problem.testCases.length === 0) {
    return next(createError(400, "No test cases available"));
  }

  if (problem.completedBy.some((u) => u.equals(req.user!._id))) {
    return res.status(200).json({ success: true, message: "Already completed", completed: true });
  }

  try {
    const submissions = problem.testCases.map((tc: any) => ({
      source_code: Buffer.from(code).toString("base64"),
      language_id: language,
      stdin: Buffer.from(tc.input).toString("base64"),
      expected_output: Buffer.from(tc.output).toString("base64"),
      time_limit: 5,
      memory_limit: 128000,
    }));

    const { data: tokens } = await submitBatch(submissions);
    const results = await pollResults(tokens.map((t: any) => t.token));

    const testCaseResults = results.map((r: any, index: number) => {
      const actualOutput = r.stdout ? r.stdout.trim() : "";
      const expectedOutput = problem.testCases[index].output.trim();
      const passed = r.status.id === 3 && actualOutput === expectedOutput;
      return {
        testCaseIndex: index,
        passed,
        actualOutput,
        expectedOutput,
        status: r.status.description,
        stderr: r.stderr || "",
        time: r.time || 0,
        memory: r.memory || 0,
      };
    });

    const allPassed = testCaseResults.every((r: any) => r.passed);

    if (allPassed) {
      problem.completedBy.push(req.user!._id);
      await problem.save();
    }

    res.status(200).json({
      success: allPassed,
      message: allPassed ? "All test cases passed" : "Some test cases failed",
      results: testCaseResults,
      completed: allPassed,
    } as ApiResponse<any>);
  } catch (error) {
    logger.error(`Judge0 error: ${(error as Error).message}`);
    return next(createError(500, `Code execution failed: ${(error as Error).message}`));
  }
});
