import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';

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
    ? 'Kode OTP Verifikasi Email - Cat Cafe Adoption'
    : 'Kode OTP Reset Password - Cat Cafe Adoption';

  const heading = isVerify ? 'Verifikasi Alamat Email Anda' : 'Permintaan Reset Password';
  const description = isVerify
    ? 'Terima kasih telah mendaftar! Masukkan kode OTP 6 digit di bawah ini untuk memverifikasi email Anda:'
    : 'Kami menerima permintaan untuk mereset password akun Anda. Masukkan kode OTP 6 digit di bawah ini:';

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #eaeaea; border-radius: 8px;">
      <h2 style="color: #333; margin-top: 0;">${heading}</h2>
      <p style="color: #555;">Halo <strong>${fullName || 'Pengguna'}</strong>,</p>
      <p style="color: #555;">${description}</p>
      <div style="background: #f4f6f8; padding: 16px; text-align: center; border-radius: 6px; margin: 20px 0;">
        <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #111;">${otp}</span>
      </div>
      <p style="color: #777; font-size: 13px;">Kode OTP ini berlaku selama <strong>10 menit</strong>. Jangan bagikan kode ini kepada siapa pun.</p>
    </div>
  `;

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

  await mailTransporter.sendMail({
    from: env.SMTP.FROM,
    to,
    subject,
    html,
  });

  logger.info(`OTP email (${purpose}) sent to ${to}`);
  return true;
};
