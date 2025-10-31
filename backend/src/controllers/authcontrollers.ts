import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { ObjectId } from "mongodb";
import { config } from "../config/env";
import { logger } from "../utils/logger";
import { createError } from "../middleware/errorMiddleware";
import asyncHandler from "../utils/requestHandler";
import { CollegeModel, getUserModel } from "../models";
import { UserRole } from "../types";
import { redisClient } from "../utils/redisClient";
import { sendMail } from "../config/mail";

// ---------------- REGISTER ----------------
export const register = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const { name, email, collegeName, branch, password, rollNumber } = req.body;

  if (!name || !email || !collegeName || !branch || !password || !rollNumber) {
    return next(createError(400, "All fields are required"));
  }
  if (password.length < 8) {
    return next(createError(400, "Password must be at least 8 characters"));
  }
  if (!/\S+@\S+\.\S+/.test(email)) {
    return next(createError(400, "Invalid email format"));
  }

  let college = await CollegeModel.findOne({ name: collegeName });
  if (!college) {
    college = new CollegeModel({
      name: collegeName,
      createdAt: new Date(),
    });
    await college.save();
  }

  const UserModel = getUserModel(college.name);
  const existingUser = await UserModel.findOne({ $or: [{ email }, { rollNumber }] });

  if (existingUser) {
    const msg =
      existingUser.email === email
        ? "User with this email already exists"
        : "User with this roll number already exists";
    return next(createError(400, msg));
  }

  // Generate OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit
  const hashedOTP = await bcrypt.hash(otp, 10);

  // Store temporary user data in Redis (expires in 5 min)
  await redisClient.setEx(
    `otp:${email}`,
    300,
    JSON.stringify({
      hashedOTP,
      name,
      collegeName,
      branch,
      rollNumber,
      password,
      collegeId: college._id.toString(),
    })
  );

  // Send OTP email
  const html = `
    <h2>Verify Your Email</h2>
    <p>Your OTP for registration is: <strong>${otp}</strong></p>
    <p>It expires in 5 minutes.</p>
  `;

  try {
    await sendMail(email, "Verify Your Email - CodeCampus", html);
  } catch (emailError) {
    logger.error(`Email send failed: ${emailError}`);
    return next(createError(500, "Failed to send OTP. Try again."));
  }

  res.status(200).json({ success: true, message: "OTP sent to your email. Please verify." });
});

// ---------------- VERIFY OTP ----------------
export const verifyOTP = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return next(createError(400, "Email and OTP are required"));
  }

  const tempData = await redisClient.get(`otp:${email}`);
  if (!tempData) {
    return next(createError(400, "OTP expired or invalid. Please request a new one."));
  }

  const { hashedOTP, name, collegeName, branch, rollNumber, password, collegeId } =
    JSON.parse(tempData);
  const isValidOTP = await bcrypt.compare(otp, hashedOTP);

  if (!isValidOTP) {
    return next(createError(400, "Invalid OTP"));
  }

  // Delete temp data
  await redisClient.del(`otp:${email}`);

  // Hash password and create user
  const hashedPassword = await bcrypt.hash(password, 10);

  const UserModel = getUserModel(collegeName);
  const user = new UserModel({
    name,
    email,
    branch,
    rollNumber,
    password: hashedPassword,
    role: UserRole.STUDENT,
    collegeId: new ObjectId(collegeId),
    collegeName,
    createdAt: new Date(),
  });

  await user.save();

  // Generate JWT
  const token = jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      collegeId: user.collegeId?.toString() || "",
      collegeName: user.collegeName,
    },
    config.JWT_SECRET,
    { expiresIn: "1d" }
  );

  res.cookie("jwt", token, {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
  });

  res
    .status(201)
    .json({ success: true, token, message: "Registration completed successfully" });
});

// ---------------- REGISTER ADMIN ----------------
export const registerAdmin = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const { token, email, password, name, rollNumber, branch } = req.body;

  if (!token || !email || !password) {
    return next(createError(400, "Token, email, and password are required"));
  }
  if (password.length < 8) {
    return next(createError(400, "Password must be at least 8 characters"));
  }
  if (!/\S+@\S+\.\S+/.test(email)) {
    return next(createError(400, "Invalid email format"));
  }

  const invitation = await redisClient.get(`invitation:${token}`);
  if (!invitation) {
    return next(createError(400, "Invalid or expired invitation"));
  }

  const { collegeId, collegeName } = JSON.parse(invitation);

  const college = await CollegeModel.findById(new ObjectId(collegeId));
  if (!college) {
    return next(createError(404, "College not found"));
  }

  const UserModel = getUserModel(collegeName);
  const existingUser = await UserModel.findOne({ email });
  if (existingUser) {
    return next(createError(400, "User with this email already exists"));
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = new UserModel({
    name: name || email.split("@")[0],
    email,
    password: hashedPassword,
    role: UserRole.FACULTY,
    collegeId: college._id,
    collegeName: college.name,
    createdAt: new Date(),
    rollNumber: rollNumber || `FACULTY-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    branch: branch || "Faculty",
  });

  await user.save();
  await redisClient.del(`invitation:${token}`);

  const jwtToken = jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      collegeId: user.collegeId?.toString() || "",
      collegeName: user.collegeName,
    },
    config.JWT_SECRET,
    { expiresIn: "1d" }
  );

  res.cookie("jwt", jwtToken, {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
  });

  res.status(201).json({ success: true, token: jwtToken, message: "Admin registered successfully" });
});

// ---------------- LOGIN ----------------
export const login = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(createError(400, "Email and password are required"));
  }

  let user: any = null;
  const colleges = await CollegeModel.find().lean();

  for (const college of colleges) {
    const UserModel = getUserModel(college.name);
    user = await UserModel.findOne({ email }).lean();
    if (user) break;
  }

  if (!user) return next(createError(401, "Invalid credentials"));

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) return next(createError(401, "Invalid credentials"));

  const token = jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      collegeId: user.collegeId?.toString() || "",
      collegeName: user.collegeName,
    },
    config.JWT_SECRET,
    { expiresIn: "1d" }
  );

  user.lastLogin = new Date();
  const UserModel = getUserModel(user.collegeName);
  await UserModel.updateOne({ _id: user._id }, { lastLogin: user.lastLogin });

  res.cookie("jwt", token, {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
  });

  res.status(200).json({ success: true, token, message: "Logged in successfully" });
});

// ---------------- GENERATE ADMIN INVITATION ----------------
export const generateAdminInvitation = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const { collegeName, uniqueCode } = req.body;

  if (!collegeName || !uniqueCode) {
    return next(createError(400, "College name and unique code are required"));
  }

  let college = await CollegeModel.findOne({ name: collegeName });
  if (!college) {
    college = new CollegeModel({ name: collegeName, createdAt: new Date() });
    await college.save();
  }

  const invitationToken = crypto.randomBytes(32).toString("hex");

  await redisClient.setEx(
    `invitation:${invitationToken}`,
    7 * 24 * 60 * 60,
    JSON.stringify({ collegeId: college._id, collegeName: college.name })
  );

  const invitationLink = `${config.FRONTEND_URL}/register-admin?token=${invitationToken}`;

  res.status(200).json({
    success: true,
    data: { invitationLink },
    message: "Invitation generated successfully",
  });
});

// ---------------- FORGOT PASSWORD ----------------
export const forgotPassword = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const { email } = req.body;

  if (!email) {
    return next(createError(400, "Email is required"));
  }

  let user: any = null;
  let collegeName: string | undefined;
  const colleges = await CollegeModel.find().lean();

  for (const college of colleges) {
    const UserModel = getUserModel(college.name);
    user = await UserModel.findOne({ email });
    if (user) {
      collegeName = college.name;
      break;
    }
  }

  if (!user) {
    return next(createError(404, "User not found"));
  }

  const otp = crypto.randomBytes(3).toString("hex").toUpperCase();
  await redisClient.setEx(`otp:${email}`, 300, otp);

  const html = `<p>Your OTP for password reset is: <strong>${otp}</strong>. It expires in 5 minutes.</p>`;

  try {
    await sendMail(email, "Password Reset OTP", html);
    res.status(200).json({ success: true, message: "OTP sent to email" });
  } catch (err) {
    logger.error(`Email send failed: ${err}`);
    return next(createError(500, "Failed to send email"));
  }
});

// ---------------- RESET PASSWORD ----------------
export const resetPassword = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    return next(createError(400, "Email, OTP, and new password required"));
  }
  if (newPassword.length < 8) {
    return next(createError(400, "Password must be at least 8 characters"));
  }

  const storedOtp = await redisClient.get(`otp:${email}`);
  if (!storedOtp || storedOtp !== otp) {
    return next(createError(400, "Invalid or expired OTP"));
  }

  let user: any = null;
  const colleges = await CollegeModel.find().lean();

  for (const college of colleges) {
    const UserModel = getUserModel(college.name);
    user = await UserModel.findOne({ email });
    if (user) {
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await UserModel.updateOne({ _id: user._id }, { password: hashedPassword });
      break;
    }
  }

  if (!user) {
    return next(createError(404, "User not found"));
  }

  await redisClient.del(`otp:${email}`);
  res.status(200).json({ success: true, message: "Password reset successfully" });
});

// ---------------- LOGOUT ----------------
export const logout = asyncHandler(async (req: Request, res: Response) => {
  res.clearCookie("jwt");
  res.status(200).json({ success: true, message: "Logged out successfully" });
});
