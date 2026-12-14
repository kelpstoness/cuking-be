import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATE_PATH = path.resolve(__dirname, 'otp-email.html');

export const EMAIL_LOGO_URL = 'https://bilikkucing.com/brand/logo-header-240.webp';

const ACCENT_COLORS = {
  verify_email: '#FFB5A9',   // Peach Pink — warm welcome
  reset_password: '#F9AF56', // Honey Amber — firmer security alert
};

// Cache raw HTML template in memory after first read
let cachedTemplate = null;

const getRawTemplate = () => {
  if (!cachedTemplate) {
    cachedTemplate = fs.readFileSync(TEMPLATE_PATH, 'utf-8');
  }
  return cachedTemplate;
};

/**
 * Escape HTML special characters in user-supplied values (e.g. fullName)
 * @param {string} value
 */
export const escapeHtml = (value) => {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const normalizeName = (fullName) => {
  const trimmed = typeof fullName === 'string' ? fullName.trim() : '';
  return trimmed || 'Sahabat Bilik Kucing';
};

const buildSupportLines = ({ contactUrl, supportEmail } = {}) => {
  if (contactUrl) {
    const safeUrl = escapeHtml(contactUrl);
    return {
      html: `Butuh bantuan? Hubungi tim Bilik Kucing melalui <a href="${safeUrl}" class="bk-link" style="color:#512E2D; font-weight:600; text-decoration:underline;">halaman kontak resmi kami</a>.`,
      text: `Butuh bantuan? Hubungi tim Bilik Kucing melalui ${contactUrl}`,
    };
  }
  if (supportEmail) {
    const safeEmail = escapeHtml(supportEmail);
    return {
      html: `Butuh bantuan? Hubungi tim Bilik Kucing di <a href="mailto:${safeEmail}" class="bk-link" style="color:#512E2D; font-weight:600; text-decoration:underline;">${safeEmail}</a>.`,
      text: `Butuh bantuan? Hubungi tim Bilik Kucing di ${supportEmail}`,
    };
  }
  return {
    html: 'Butuh bantuan? Hubungi tim Bilik Kucing melalui halaman kontak resmi kami.',
    text: 'Butuh bantuan? Hubungi tim Bilik Kucing melalui halaman kontak resmi kami.',
  };
};

const getEmailCopy = ({ purpose, otp, expiresMinutes, contactUrl, supportEmail }) => {
  const isVerify = purpose === 'verify_email';
  const support = buildSupportLines({ contactUrl, supportEmail });

  return {
    accentColor: isVerify ? ACCENT_COLORS.verify_email : ACCENT_COLORS.reset_password,
    // Security: only expose OTP in preheader for verify_email; hide it on reset_password
    preheader: isVerify
      ? `Kode OTP verifikasi Bilik Kucing Anda: ${otp} (berlaku ${expiresMinutes} menit).`
      : `Buka email ini untuk melihat kode OTP atur ulang kata sandi Bilik Kucing Anda (berlaku ${expiresMinutes} menit).`,
    heading: isVerify ? 'Selamat Datang di Bilik Kucing!' : 'Atur Ulang Kata Sandi Anda',
    introHtml: isVerify
      ? 'Terima kasih sudah bergabung bersama keluarga <strong>Bilik Kucing Cat Cafe &amp; Eatery</strong>. Satu langkah lagi untuk mengaktifkan akun Anda — masukkan kode OTP berikut di situs Bilik Kucing:'
      : 'Kami menerima permintaan untuk mengatur ulang kata sandi akun <strong>Bilik Kucing</strong> Anda. Masukkan kode OTP di bawah ini di situs Bilik Kucing untuk melanjutkan:',
    introText: isVerify
      ? 'Terima kasih sudah bergabung bersama keluarga Bilik Kucing Cat Cafe & Eatery. Satu langkah lagi untuk mengaktifkan akun Anda — masukkan kode OTP berikut di situs Bilik Kucing:'
      : 'Kami menerima permintaan untuk mengatur ulang kata sandi akun Bilik Kucing Anda. Masukkan kode OTP di bawah ini di situs Bilik Kucing untuk melanjutkan:',
    recoveryHint: isVerify
      ? 'Kode sudah kedaluwarsa atau terlambat masuk? Anda dapat meminta kode verifikasi baru langsung di halaman verifikasi Bilik Kucing.'
      : 'Kode sudah kedaluwarsa atau terlambat masuk? Anda dapat meminta kode baru langsung di halaman Lupa Kata Sandi Bilik Kucing.',
    safetyNote: isVerify
      ? 'Jika Anda tidak merasa mendaftar di Bilik Kucing, Anda dapat mengabaikan email ini dengan tenang.'
      : 'Jika Anda tidak meminta atur ulang kata sandi, Anda dapat mengabaikan email ini — akun Anda tetap aman.',
    supportHtml: support.html,
    supportText: support.text,
  };
};

/**
 * Render otp-email.html with safe single-pass replacement, HTML escaping, and CID logo
 * @param {object} params
 * @param {string} params.fullName
 * @param {string} params.otp
 * @param {'verify_email' | 'reset_password'} params.purpose
 * @param {number} [params.expiresMinutes=10]
 * @param {string} [params.contactUrl]
 * @param {string} [params.supportEmail]
 * @param {string} [params.logoSrc]
 */
export const buildOtpEmailHtml = ({
  fullName,
  otp,
  purpose,
  expiresMinutes = 10,
  contactUrl,
  supportEmail,
  logoSrc = EMAIL_LOGO_URL,
}) => {
  const copy = getEmailCopy({ purpose, otp, expiresMinutes, contactUrl, supportEmail });
  const safeName = escapeHtml(normalizeName(fullName));
  const safeOtp = escapeHtml(otp);
  const spokenOtp = escapeHtml(String(otp).split('').join(' '));

  const replacements = {
    '../assets/logo-white.png': logoSrc,
    '{{ACCENT_COLOR}}': copy.accentColor,
    '{{PREHEADER}}': escapeHtml(copy.preheader),
    '{{HEADING}}': copy.heading,
    '{{FULL_NAME}}': safeName,
    '{{INTRO}}': copy.introHtml,
    '{{OTP}}': safeOtp,
    '{{OTP_SPOKEN}}': spokenOtp,
    '{{EXPIRES_MINUTES}}': escapeHtml(String(expiresMinutes)),
    '{{RECOVERY_HINT}}': copy.recoveryHint,
    '{{SAFETY_NOTE}}': copy.safetyNote,
    '{{SUPPORT_LINE}}': copy.supportHtml,
    '{{YEAR}}': String(new Date().getFullYear()),
  };

  // Single-pass regex replacement prevents a value like "{{OTP}}" in fullName from re-expanding
  const pattern = /\.\.\/assets\/logo-white\.png|\{\{[A-Z_]+\}\}/g;
  return getRawTemplate().replace(pattern, (token) =>
    Object.prototype.hasOwnProperty.call(replacements, token) ? replacements[token] : token
  );
};

/**
 * Build plain-text MIME fallback for deliverability, smartwatches, and text-only email clients
 * @param {object} params
 * @param {string} params.fullName
 * @param {string} params.otp
 * @param {'verify_email' | 'reset_password'} params.purpose
 * @param {number} [params.expiresMinutes=10]
 * @param {string} [params.contactUrl]
 * @param {string} [params.supportEmail]
 */
export const buildOtpEmailText = ({
  fullName,
  otp,
  purpose,
  expiresMinutes = 10,
  contactUrl,
  supportEmail,
}) => {
  const copy = getEmailCopy({ purpose, otp, expiresMinutes, contactUrl, supportEmail });
  const name = normalizeName(fullName);

  return [
    'BILIK KUCING — Cat Cafe & Eatery',
    copy.heading,
    '',
    `Halo, ${name}!`,
    '',
    copy.introText,
    '',
    `KODE OTP ANDA: ${otp}`,
    `(Berlaku selama ${expiresMinutes} menit)`,
    '',
    copy.recoveryHint,
    '',
    'Demi keamanan akun Anda, jangan bagikan kode OTP ini kepada siapa pun, termasuk pihak yang mengaku dari Bilik Kucing.',
    copy.safetyNote,
    '',
    copy.supportText,
    `© ${new Date().getFullYear()} Bilik Kucing. Email ini dikirim otomatis, mohon tidak membalas langsung.`,
  ].join('\n');
};
