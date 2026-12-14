import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';
import { SiteSettingRepository } from '../repositories/siteSetting.repository.js';
import {
  EMAIL_LOGO_URL,
  buildOtpEmailHtml,
  buildOtpEmailText,
} from '../templates/otpEmail.template.js';
import {
  buildReservationEmailHtml,
  buildReservationEmailText,
  getReservationEmailSubject,
} from '../templates/reservationEmail.template.js';

const isHttpUrl = (value) => {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

/**
 * Resolves the public HTTP(S) logo URL for emails from site_settings with a safe fallback.
 */
export const resolveEmailLogoUrl = async (explicitLogoUrl = null) => {
  if (isHttpUrl(explicitLogoUrl)) {
    return explicitLogoUrl.trim();
  }

  try {
    const settings = await SiteSettingRepository.getFirst();
    if (isHttpUrl(settings?.logo_url)) {
      return settings.logo_url.trim();
    }
  } catch (err) {
    logger.warn(`Failed to load logo_url from site_settings: ${err.message}`);
  }

  return EMAIL_LOGO_URL;
};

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
 * Send 6-digit OTP email (HTML + plain-text fallback) for Email Verification or Password Reset
 * Falls back to console logging when SMTP credentials are not configured
 * @param {object} params
 * @param {string} params.to
 * @param {string} params.fullName
 * @param {string} params.otp
 * @param {'verify_email' | 'reset_password'} params.purpose
 * @param {number} [params.expiresMinutes=10]
 */
export const sendOtpEmail = async ({
  to,
  fullName,
  otp,
  purpose,
  expiresMinutes = 10,
  logoUrl = null,
}) => {
  if (env.NODE_ENV === 'test') {
    return true;
  }

  const mailTransporter = getTransporter();
  if (!mailTransporter) {
    logger.info(
      `[DEV MAILER] SMTP not configured. OTP (${purpose}) for ${to}: >>> ${otp} <<< (expires in ${expiresMinutes}m)`
    );
    return true;
  }

  const isVerify = purpose === 'verify_email';
  const subject = isVerify
    ? 'Kode OTP Verifikasi Email — Bilik Kucing'
    : 'Kode OTP Atur Ulang Kata Sandi — Bilik Kucing';

  const logoSrc = await resolveEmailLogoUrl(logoUrl);
  const html = buildOtpEmailHtml({ fullName, otp, purpose, expiresMinutes, logoSrc });
  const text = buildOtpEmailText({ fullName, otp, purpose, expiresMinutes });

  await mailTransporter.sendMail({
    from: env.SMTP.FROM,
    to,
    subject,
    text,
    html,
  });

  logger.info(`OTP email (${purpose}) sent to ${to}`);
  return true;
};

/**
 * Send reservation receipt / status update email (best-effort; never throws on SMTP failure)
 * @param {object} params
 * @param {string} params.to
 * @param {object} params.reservation
 * @param {'created' | 'confirmed' | 'cancelled'} [params.event='created']
 * @param {'admin' | 'user'} [params.cancelledBy='admin']
 * @param {string | null} [params.whatsappUrl]
 * @param {object} [params.cafeInfo]
 * @param {string} [params.bookingUrl]
 * @param {string} [params.contactUrl]
 * @param {string} [params.supportEmail]
 */
export const sendReservationEmail = async (
  {
    to,
    reservation,
    event = 'created',
    cancelledBy = 'admin',
    whatsappUrl,
    cafeInfo,
    bookingUrl,
    contactUrl,
    supportEmail,
    logoUrl = null,
  },
  { throwOnError = false } = {}
) => {
  if (!to) return false;

  if (env.NODE_ENV === 'test') {
    return true;
  }

  const mailTransporter = getTransporter();
  if (!mailTransporter) {
    logger.info(
      `[DEV MAILER] SMTP not configured. Reservation email (${event}) for ${to}: ${reservation?.reservation_code}`
    );
    return true;
  }

  const subject = getReservationEmailSubject({
    event,
    reservationCode: reservation?.reservation_code,
  });
  const logoSrc = await resolveEmailLogoUrl(logoUrl);
  const html = buildReservationEmailHtml({
    reservation,
    event,
    cancelledBy,
    whatsappUrl,
    cafeInfo,
    bookingUrl,
    contactUrl,
    supportEmail,
    logoSrc,
  });
  const text = buildReservationEmailText({
    reservation,
    event,
    cancelledBy,
    whatsappUrl,
    cafeInfo,
    bookingUrl,
    contactUrl,
    supportEmail,
  });

  try {
    await mailTransporter.sendMail({
      from: env.SMTP.FROM,
      to,
      subject,
      text,
      html,
    });
    logger.info(`Reservation email (${event}) sent to ${to} (${reservation?.reservation_code})`);
    return true;
  } catch (err) {
    logger.warn(
      `Failed to send reservation email (${event}) to ${to} (${reservation?.reservation_code}): ${err.message}`
    );
    if (throwOnError) {
      throw err;
    }
    return false;
  }
};

