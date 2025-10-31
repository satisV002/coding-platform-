import dotenv from 'dotenv';

dotenv.config();

export const config = {
  PORT: process.env.PORT || "5002",
  MONGO_URI: process.env.MONGO_URI || 'mongodb://localhost:27017/codersplace',
  JWT_SECRET: process.env.JWT_SECRET || 'your_jwt_secret',
  REDIS: process.env.REDIS || 'redis://localhost:6379',
  NODE_ENV: process.env.NODE_ENV || 'development',
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || "http://localhost:3000",
  FRONTEND_URL: process.env.FRONTEND_URL || "http://localhost:5002",
  MAIL_HOST: process.env.MAIL_HOST || 'smtp.gmail.com',
  MAIL_PORT: process.env.MAIL_PORT || '587',
  MAIL_USER: process.env.MAIL_USER || '',
  MAIL_PASS: process.env.MAIL_PASS || '',
  JUDGE0_URL: process.env.JUDGE0_URL || 'https://judge0-ce.p.rapidapi.com',
  JUDGE0_KEY: process.env.JUDGE0_KEY || ''
};