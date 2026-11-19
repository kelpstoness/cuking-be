import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATE_PATH = path.resolve(__dirname, 'otp-email.html');

export const LOGO_CID = 'bilik-kucing-logo';

// Cache raw HTML template in memory after first read
let cachedTemplate = null;

const getRawTemplate = () => {
  if (!cachedTemplate) {
    cachedTemplate = fs.readFileSync(TEMPLATE_PATH, 'utf-8');
  }
  return cachedTemplate;
};

/**
 * Render otp-email.html with dynamic OTP data and email CID logo
 * @param {object} params
 * @param {string} params.fullName
 * @param {string} params.otp
 * @param {'verify_email' | 'reset_password'} params.purpose
 * @param {string} [params.logoSrc]
 */
export const buildOtpEmailHtml = ({
  fullName,
  otp,
  purpose,
  logoSrc = `cid:${LOGO_CID}`,
}) => {
  const isVerify = purpose === 'verify_email';

  const replacements = {
    '../assets/logo-white.png': logoSrc,
    '{{BADGE_TEXT}}': isVerify ? 'VERIFIKASI EMAIL' : 'RESET PASSWORD',
    '{{HEADING}}': isVerify ? 'Selamat Datang di Bilik Kucing!' : 'Atur Ulang Kata Sandi Anda',
    '{{FULL_NAME}}': fullName || 'Cat Lovers',
    '{{INTRO}}': isVerify
      ? 'Terima kasih sudah bergabung bersama keluarga <strong>Bilik Kucing Cat Cafe &amp; Eatery</strong>. Satu langkah lagi untuk mengaktifkan akun Anda — masukkan kode OTP berikut di aplikasi:'
      : 'Kami menerima permintaan untuk mengatur ulang kata sandi akun <strong>Bilik Kucing</strong> Anda. Gunakan kode OTP di bawah ini untuk melanjutkan:',
    '{{OTP}}': otp,
    '{{SAFETY_NOTE}}': isVerify
      ? 'Jika Anda tidak merasa mendaftar di Bilik Kucing, silakan abaikan email ini dengan tenang.'
      : 'Jika Anda tidak meminta reset kata sandi, segera abaikan email ini — akun Anda tetap aman.',
    '{{YEAR}}': String(new Date().getFullYear()),
  };

  let html = getRawTemplate();
  for (const [token, value] of Object.entries(replacements)) {
    html = html.replaceAll(token, value);
  }

  return html;
};
