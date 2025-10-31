import { Request, Response, NextFunction } from "express";
import mongoose, { Types } from "mongoose";
import { WeeklyTestModel } from "../models";
import { createError } from "../middleware/errorMiddleware";
import { logger } from "../utils/logger";
import asyncHandler from "../utils/requestHandler";
import { ApiResponse, AuthRequestHandler, WeeklyTest, WeeklyTestPayload } from "../types";

export const createWeeklyTest: AuthRequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { weekNumber, title, questions, questionsModel, deadline, timeLimit, branchSpecific, maxScore, collegeId } = req.body as WeeklyTestPayload;

  if (!title || !weekNumber || !questionsModel || !deadline) {
    return next(createError(400, "Required fields missing"));
  }

  const weeklyTest = new WeeklyTestModel({
    weekNumber,
    title,
    questions,
    questionsModel,
    deadline: typeof deadline === 'string' ? new Date(deadline) : deadline,
    timeLimit,
    branchSpecific,
    maxScore,
    collegeId,
    createdAt: new Date(),
  });

  await weeklyTest.save();

  res.status(201).json({
    success: true,
    data: weeklyTest,
    message: "Weekly test created successfully",
  } as ApiResponse<WeeklyTest>);
});

export const updateWeeklyTest: AuthRequestHandler<{ testId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { testId } = req.params;
  const payload = req.body as Partial<WeeklyTestPayload>;

  // Convert deadline to Date if provided
  if (payload.deadline) {
    payload.deadline = typeof payload.deadline === 'string' ? new Date(payload.deadline) : payload.deadline;
  }

  const weeklyTest = await WeeklyTestModel.findByIdAndUpdate(
    testId,
    { ...payload, updatedAt: new Date() },
    { new: true }
  );

  if (!weeklyTest) {
    return next(createError(404, "Weekly test not found"));
  }

  res.status(200).json({
    success: true,
    data: weeklyTest,
    message: "Weekly test updated successfully",
  } as ApiResponse<WeeklyTest>);
});

export const deleteWeeklyTest: AuthRequestHandler<{ testId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { testId } = req.params;

  const weeklyTest = await WeeklyTestModel.findByIdAndDelete(testId);

  if (!weeklyTest) {
    return next(createError(404, "Weekly test not found"));
  }

  res.status(200).json({
    success: true,
    message: "Weekly test deleted successfully",
  } as ApiResponse<void>);
});

export const getWeeklyTests: AuthRequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    return next(createError(401, "Not authenticated"));
  }

  const { id, title } = req.query as { id?: string; title?: string };

  let query: any = {};
  if (id) query._id = id;
  if (title) query.title = { $regex: title, $options: 'i' };

  const weeklyTests = await WeeklyTestModel.find(query).lean();

  // Add completion status for the logged-in user
  const data = weeklyTests.map((wt: any) => ({
    ...wt,
    completed: wt.completedBy && wt.completedBy.some((id: Types.ObjectId) => id.equals(req.user!._id)),
  }));

  res.status(200).json({
    success: true,
    data,
    message: "Weekly tests retrieved successfully",
  } as ApiResponse<any[]>);
});

export const submitWeeklyTest: AuthRequestHandler<{ testId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    logger.warn(`No user in submitWeeklyTest, IP=${req.ip}`);
    return next(createError(401, "Not authenticated"));
  }

  const { testId } = req.params;
  const { answers } = req.body;

  if (!answers || !Array.isArray(answers)) {
    return next(createError(400, "Answers array is required"));
  }

  const weeklyTest = await WeeklyTestModel.findById(testId);
  if (!weeklyTest) {
    return next(createError(404, "Weekly test not found"));
  }

  if (new Date() > weeklyTest.deadline) {
    return next(createError(400, "Deadline passed"));
  }

  // Check if already completed
  if (weeklyTest.completedBy.some((id: Types.ObjectId) => id.equals(req.user!._id))) {
    res.status(200).json({ success: true, message: "Already completed" });
    return;
  }

  if (!weeklyTest.questions || !Array.isArray(weeklyTest.questions)) {
    return next(createError(400, "No questions found in weekly test"));
  }

  let score = 0;
  const totalQuestions = weeklyTest.questions.length;
  weeklyTest.questions.forEach((q: any, i: number) => {
    if (answers[i] === q.correct) score++;
  });
  const finalScore = ((score / totalQuestions) * (weeklyTest.maxScore || 100)).toFixed(2);

  // Mark as completed and add score
  weeklyTest.completedBy.push(new mongoose.Types.ObjectId(req.user!._id));
  weeklyTest.scores.push({ userId: new mongoose.Types.ObjectId(req.user!._id), score: Number(finalScore) });
  await weeklyTest.save();

  res.status(200).json({
    success: true,
    score: Number(finalScore),
    total: weeklyTest.maxScore || 100,
    completed: true,
  });
});