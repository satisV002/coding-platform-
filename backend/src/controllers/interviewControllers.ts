import { Request, Response, NextFunction } from "express";
import mongoose, { Types } from "mongoose";
import { InterviewModel } from "../models";
import { createError } from "../middleware/errorMiddleware";
import { logger } from "../utils/logger";
import asyncHandler from "../utils/requestHandler";
import { ApiResponse, AuthRequestHandler, Interview, InterviewPayload } from "../types";

export const createInterview: AuthRequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { title, questions, collegeId } = req.body as InterviewPayload;

  if (!title) {
    return next(createError(400, "Title is required"));
  }

  const interview = new InterviewModel({
    title,
    questions,
    collegeId,
    createdAt: new Date(),
  });

  await interview.save();

  res.status(201).json({
    success: true,
    data: interview,
    message: "Interview created successfully",
  } as ApiResponse<Interview>);
});

export const updateInterview: AuthRequestHandler<{ interviewId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { interviewId } = req.params;
  const payload = req.body as Partial<InterviewPayload>;

  const interview = await InterviewModel.findByIdAndUpdate(
    interviewId,
    { ...payload, updatedAt: new Date() },
    { new: true }
  );

  if (!interview) {
    return next(createError(404, "Interview not found"));
  }

  res.status(200).json({
    success: true,
    data: interview,
    message: "Interview updated successfully",
  } as ApiResponse<Interview>);
});

export const deleteInterview: AuthRequestHandler<{ interviewId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { interviewId } = req.params;

  const interview = await InterviewModel.findByIdAndDelete(interviewId);

  if (!interview) {
    return next(createError(404, "Interview not found"));
  }

  res.status(200).json({
    success: true,
    message: "Interview deleted successfully",
  } as ApiResponse<void>);
});

export const getInterviews: AuthRequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    return next(createError(401, "Not authenticated"));
  }

  const { id, title } = req.query as { id?: string; title?: string };

  let query: any = {};
  if (id) query._id = id;
  if (title) query.title = { $regex: title, $options: 'i' };

  const interviews = await InterviewModel.find(query).lean();

  // Add completion status for the logged-in user
  const data = interviews.map((i: any) => ({
    ...i,
    completed: i.completedBy && i.completedBy.some((id: Types.ObjectId) => id.equals(req.user!._id)),
  }));

  res.status(200).json({
    success: true,
    data,
    message: "Interviews retrieved successfully",
  } as ApiResponse<any[]>);
});

export const submitInterview: AuthRequestHandler<{ interviewId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    logger.warn(`No user in submitInterview, IP=${req.ip}`);
    return next(createError(401, "Not authenticated"));
  }

  const { interviewId } = req.params;
  const { answers } = req.body;

  if (!answers || !Array.isArray(answers)) {
    return next(createError(400, "Answers array is required"));
  }

  const interview = await InterviewModel.findById(interviewId);
  if (!interview) {
    return next(createError(404, "Interview not found"));
  }

  // Check if already completed
  if (interview.completedBy.some((id: Types.ObjectId) => id.equals(req.user!._id))) {
    res.status(200).json({ success: true, message: "Already completed" });
    return;
  }

  // Handle possibly undefined questions
  if (!interview.questions || !Array.isArray(interview.questions)) {
    return next(createError(400, "No questions found in interview"));
  }

  let score = 0;
  const totalQuestions = interview.questions.length;
  interview.questions.forEach((q: any, i: number) => {
    if (answers[i] === q.correct) score++;
  });
  const percentage = (score / totalQuestions) * 100;

  // Mark as completed
  interview.completedBy.push(new mongoose.Types.ObjectId(req.user!._id));
  await interview.save();

  res.status(200).json({
    success: true,
    score,
    total: totalQuestions,
    percentage,
    completed: true,
  });
});