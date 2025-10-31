import nodemailer from 'nodemailer';
import { config } from './env';

const transporter = nodemailer.createTransport({
  host: config.MAIL_HOST,
  port: Number(config.MAIL_PORT),
  secure: false, // Use TLS
  auth: {
    user: config.MAIL_USER,
    pass: config.MAIL_PASS,
  },
});

export const sendMail = async (to: string, subject: string, html: string) => {
  await transporter.sendMail({
    from: config.MAIL_USER,
    to,
    subject,
    html,
  });
};