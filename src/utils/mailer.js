import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';
import { buildOtpEmailHtml, LOGO_CID } from '../templates/otpEmail.template.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WHITE_LOGO_PATH = path.resolve(__dirname, '../assets/logo-white.png');

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;

  if (!env.SMTP.USER || !env.SMTP.PASS) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host: env.SMTP.HOST,
    port: env.SMTP.PORT,
    secure: env.SMTP.PORT === 465,
    auth: {
      user: env.SMTP.USER,
      pass: env.SMTP.PASS,
    },
  });

  return transporter;
};

/**
 * Send 6-digit OTP email for Email Verification or Password Reset
 * Falls back to console logging when SMTP credentials are not configured
 * @param {object} params
 * @param {string} params.to
 * @param {string} params.fullName
 * @param {string} params.otp
 * @param {'verify_email' | 'reset_password'} params.purpose
 */
export const sendOtpEmail = async ({ to, fullName, otp, purpose }) => {
  const isVerify = purpose === 'verify_email';
  const subject = isVerify
    ? 'Kode OTP Verifikasi Email — Bilik Kucing'
    : 'Kode OTP Reset Password — Bilik Kucing';

  const html = buildOtpEmailHtml({ fullName, otp, purpose });

  if (env.NODE_ENV === 'test') {
    return true;
  }

  const mailTransporter = getTransporter();
  if (!mailTransporter) {
    logger.info(
      `[DEV MAILER] SMTP not configured. OTP (${purpose}) for ${to}: >>> ${otp} <<< (expires in 10m)`
    );
    return true;
  }

  const attachments = fs.existsSync(WHITE_LOGO_PATH)
    ? [
        {
          filename: 'logo-white.png',
          path: WHITE_LOGO_PATH,
          cid: LOGO_CID,
        },
      ]
    : [];

  await mailTransporter.sendMail({
    from: env.SMTP.FROM,
    to,
    subject,
    html,
    attachments,
  });

  logger.info(`OTP email (${purpose}) sent to ${to}`);
  return true;
};
