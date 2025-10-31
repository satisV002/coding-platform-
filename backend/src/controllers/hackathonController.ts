import { Request, Response, NextFunction } from "express";
import { HackathonModel } from "../models";
import { createError } from "../middleware/errorMiddleware";
import { logger } from "../utils/logger";
import asyncHandler from "../utils/requestHandler";
import { ApiResponse, AuthRequestHandler, Hackathon, HackathonPayload } from "../types";

export const createHackathon: AuthRequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { title, description, link, startDate, endDate } = req.body as HackathonPayload;

  if (!title || !startDate || !endDate) {
    return next(createError(400, "Title, startDate, and endDate are required"));
  }

  const hackathon = new HackathonModel({
    title,
    description,
    link,
    startDate: new Date(startDate), // Mongoose converts string to Date
    endDate: new Date(endDate),
    createdAt: new Date(),
  });

  await hackathon.save();

  res.status(201).json({
    success: true,
    data: hackathon,
    message: "Hackathon created successfully",
  } as ApiResponse<Hackathon>);
});

export const updateHackathon: AuthRequestHandler<{ hackathonId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { hackathonId } = req.params;
  const payload = req.body as Partial<HackathonPayload>;

  // Do not convert strings to Date objects in payload; let Mongoose handle it
  const hackathon = await HackathonModel.findByIdAndUpdate(
    hackathonId,
    { ...payload, updatedAt: new Date() },
    { new: true }
  );

  if (!hackathon) {
    return next(createError(404, "Hackathon not found"));
  }

  res.status(200).json({
    success: true,
    data: hackathon,
    message: "Hackathon updated successfully",
  } as ApiResponse<Hackathon>);
});

export const deleteHackathon: AuthRequestHandler<{ hackathonId: string }> = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.role !== "superadmin") {
    return next(createError(403, "Not authorized"));
  }

  const { hackathonId } = req.params;

  const hackathon = await HackathonModel.findByIdAndDelete(hackathonId);

  if (!hackathon) {
    return next(createError(404, "Hackathon not found"));
  }

  res.status(200).json({
    success: true,
    message: "Hackathon deleted successfully",
  } as ApiResponse<void>);
});

export const getHackathons: AuthRequestHandler = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    return next(createError(401, "Not authenticated"));
  }

  const { id, title } = req.query as { id?: string; title?: string };

  let query: any = {};
  if (id) query._id = id;
  if (title) query.title = { $regex: title, $options: 'i' };

  const hackathons = await HackathonModel.find(query).lean();

  // Add completion status for the logged-in user
  const data = hackathons.map((h: any) => ({
    ...h,
    completed: h.completedBy && h.completedBy.includes(req.user!._id.toString()),
  }));

  res.status(200).json({
    success: true,
    data,
    message: "Hackathons retrieved successfully",
  } as ApiResponse<any[]>);
});