import { Request, Response, NextFunction } from "express";
import mongoose, { Types } from "mongoose";
import { QuizModel } from "../models";
import { createError } from "../middleware/errorMiddleware";
import { logger } from "../utils/logger";
import asyncHandler from "../utils/requestHandler";
import { ApiResponse, AuthRequestHandler, Quiz, QuizPayload } from "../types";

export const createQuiz: AuthRequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { title, questions, collegeId } = req.body as QuizPayload;

  if (!title) {
    return next(createError(400, "Title is required"));
  }

  const quiz = new QuizModel({
    title,
    questions,
    collegeId,
    createdAt: new Date(),
  });

  await quiz.save();

  res.status(201).json({
    success: true,
    data: quiz,
    message: "Quiz created successfully",
  } as ApiResponse<Quiz>);
});

export const updateQuiz: AuthRequestHandler<{ quizId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { quizId } = req.params;
  const payload = req.body as Partial<QuizPayload>;

  const quiz = await QuizModel.findByIdAndUpdate(
    quizId,
    { ...payload, updatedAt: new Date() },
    { new: true }
  );

  if (!quiz) {
    return next(createError(404, "Quiz not found"));
  }

  res.status(200).json({
    success: true,
    data: quiz,
    message: "Quiz updated successfully",
  } as ApiResponse<Quiz>);
});

export const deleteQuiz: AuthRequestHandler<{ quizId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { quizId } = req.params;

  const quiz = await QuizModel.findByIdAndDelete(quizId);

  if (!quiz) {
    return next(createError(404, "Quiz not found"));
  }

  res.status(200).json({
    success: true,
    message: "Quiz deleted successfully",
  } as ApiResponse<void>);
});

export const getQuizzes: AuthRequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    return next(createError(401, "Not authenticated"));
  }

  const { id, title } = req.query as { id?: string; title?: string };

  let query: any = {};
  if (id) query._id = id;
  if (title) query.title = { $regex: title, $options: 'i' };

  const quizzes = await QuizModel.find(query).lean();

  // Add completion status for the logged-in user
  const data = quizzes.map((q: any) => ({
    ...q,
    completed: q.completedBy && q.completedBy.some((id: Types.ObjectId) => id.equals(req.user!._id)),
  }));

  res.status(200).json({
    success: true,
    data,
    message: "Quizzes retrieved successfully",
  } as ApiResponse<any[]>);
});

export const submitQuiz: AuthRequestHandler<{ quizId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    logger.warn(`No user in submitQuiz, IP=${req.ip}`);
    return next(createError(401, "Not authenticated"));
  }

  const { quizId } = req.params;
  const { answers } = req.body;

  if (!answers || !Array.isArray(answers)) {
    return next(createError(400, "Answers array is required"));
  }

  const quiz = await QuizModel.findById(quizId);
  if (!quiz) {
    return next(createError(404, "Quiz not found"));
  }

  // Check if already completed
  if (quiz.completedBy.some((id: Types.ObjectId) => id.equals(req.user!._id))) {
    res.status(200).json({ success: true, message: "Already completed" });
    return;
  }

  if (!quiz.questions || !Array.isArray(quiz.questions)) {
    return next(createError(400, "No questions found in quiz"));
  }

  let score = 0;
  const totalQuestions = quiz.questions.length;
  quiz.questions.forEach((q: any, i: number) => {
    if (answers[i] === q.correct) score++;
  });
  const percentage = (score / totalQuestions) * 100;

  // Mark as completed
  quiz.completedBy.push(new mongoose.Types.ObjectId(req.user!._id));
  await quiz.save();

  res.status(200).json({
    success: true,
    score,
    total: totalQuestions,
    percentage,
    completed: true,
  });
});