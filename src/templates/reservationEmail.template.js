import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LOGO_CID, escapeHtml } from './otpEmail.template.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATE_PATH = path.resolve(__dirname, 'reservation-email.html');

const EVENT_CONFIG = {
  created: {
    accentColor: '#F9AF56',
    heading: 'Reservasi Meja Diterima!',
    statusBadge: 'Menunggu Konfirmasi',
    preheader: (code) =>
      `Bukti reservasi meja Bilik Kucing (${code}) berhasil dicatat. Menunggu konfirmasi Admin.`,
    introHtml:
      'Terima kasih sudah melakukan reservasi di <strong>Bilik Kucing Cat Cafe &amp; Eatery</strong>. Permintaan meja Anda telah kami catat dan sedang menunggu konfirmasi dari tim kafe:',
    introText:
      'Terima kasih sudah melakukan reservasi di Bilik Kucing Cat Cafe & Eatery. Permintaan meja Anda telah kami catat dan sedang menunggu konfirmasi dari tim kafe:',
    footnote:
      'Anda dapat menghubungi Admin melalui WhatsApp untuk konfirmasi lebih cepat atau menyampaikan penyesuaian jadwal.',
  },
  confirmed: {
    accentColor: '#69B5AB',
    heading: 'Reservasi Meja Dikonfirmasi!',
    statusBadge: 'Dikonfirmasi',
    preheader: (code) =>
      `Kabar baik! Reservasi meja Bilik Kucing (${code}) Anda sudah dikonfirmasi.`,
    introHtml:
      'Kabar baik! Reservasi meja Anda di <strong>Bilik Kucing Cat Cafe &amp; Eatery</strong> telah dikonfirmasi oleh Admin kami. Kami tunggu kedatangan Anda:',
    introText:
      'Kabar baik! Reservasi meja Anda di Bilik Kucing Cat Cafe & Eatery telah dikonfirmasi oleh Admin kami. Kami tunggu kedatangan Anda:',
    footnote:
      'Mohon datang maksimal 15 menit dari jadwal reservasi. Jika berhalangan hadir atau ingin mengubah waktu, segera kabari Admin melalui WhatsApp.',
  },
  cancelled: {
    accentColor: '#FFB5A9',
    heading: 'Reservasi Meja Dibatalkan',
    statusBadge: 'Dibatalkan',
    preheader: (code) =>
      `Informasi pembaruan: Reservasi meja Bilik Kucing (${code}) telah dibatalkan.`,
    introHtml:
      'Reservasi meja Anda di <strong>Bilik Kucing Cat Cafe &amp; Eatery</strong> dengan kode di bawah ini telah berstatus <strong>Dibatalkan</strong>:',
    introText:
      'Reservasi meja Anda di Bilik Kucing Cat Cafe & Eatery dengan kode di bawah ini telah berstatus Dibatalkan:',
    footnote:
      'Jika pembatalan ini tidak sesuai atau Anda ingin menjadwalkan kunjungan baru, silakan buat reservasi ulang melalui situs web Bilik Kucing.',
  },
};

let cachedTemplate = null;

const getRawTemplate = () => {
  if (!cachedTemplate) {
    cachedTemplate = fs.readFileSync(TEMPLATE_PATH, 'utf-8');
  }
  return cachedTemplate;
};

const normalizeCustomerName = (name) => {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  return trimmed || 'Sahabat Bilik Kucing';
};

const formatTimeWib = (rawTime) => {
  const clean = String(rawTime || '').trim();
  if (!clean) return '-';
  return /wib$/i.test(clean) ? clean : `${clean} WIB`;
};

const buildDetailEntries = (reservation = {}) => {
  const entries = [
    ['Tanggal', reservation.reservation_date || '-'],
    ['Jam', formatTimeWib(reservation.reservation_time)],
    ['Jumlah Tamu', `${reservation.guest_count ?? 2} orang`],
  ];

  if (reservation.table_area) {
    entries.push(['Area Meja', reservation.table_area]);
  }
  if (reservation.table_number) {
    entries.push(['Nomor Meja', reservation.table_number]);
  }
  if (reservation.special_requests) {
    entries.push(['Catatan Khusus', reservation.special_requests]);
  }
  if (reservation.admin_notes) {
    entries.push(['Catatan Admin', reservation.admin_notes]);
  }

  return entries;
};

const buildDetailsRowsHtml = (entries) => {
  return entries
    .map(([label, value], index) => {
      const borderStyle = index === entries.length - 1 ? '' : 'border-bottom:1px solid #EFEAE0;';
      return [
        '<tr>',
        `<td class="bk-detail-row bk-muted" width="40%" style="padding:12px 16px; ${borderStyle} font-family:'Noto Sans', Arial, sans-serif; font-size:13px; font-weight:500; color:#7A5A58; vertical-align:top;">${escapeHtml(label)}</td>`,
        `<td class="bk-detail-row bk-text" width="60%" style="padding:12px 16px; ${borderStyle} font-family:'Noto Sans', Arial, sans-serif; font-size:13px; font-weight:700; color:#512E2D; text-align:right; vertical-align:top; overflow-wrap:break-word; word-break:break-word;">${escapeHtml(String(value))}</td>`,
        '</tr>',
      ].join('');
    })
    .join('\n');
};

const buildActionBlockHtml = (whatsappUrl, event) => {
  if (!whatsappUrl || event === 'cancelled') return '';
  const safeUrl = escapeHtml(whatsappUrl);
  return `
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="center" style="padding-bottom:22px;">
                    <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="bk-cta-btn" style="display:inline-block; background-color:#512E2D; color:#F4F1E5; font-family:'Fredoka', 'Trebuchet MS', Arial, sans-serif; font-size:15px; font-weight:600; text-decoration:none; padding:12px 24px; border-radius:999px;">
                      Hubungi Admin via WhatsApp
                    </a>
                  </td>
                </tr>
              </table>`;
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

export const getReservationEmailSubject = ({ event = 'created', reservationCode }) => {
  const code = reservationCode || '-';
  if (event === 'confirmed') {
    return `Reservasi Meja Dikonfirmasi (${code}) — Bilik Kucing`;
  }
  if (event === 'cancelled') {
    return `Reservasi Meja Dibatalkan (${code}) — Bilik Kucing`;
  }
  return `Bukti Reservasi Meja (${code}) — Bilik Kucing`;
};

/**
 * Render reservation-email.html with safe single-pass replacement, HTML escaping, and CID logo
 * @param {object} params
 * @param {object} params.reservation
 * @param {'created' | 'confirmed' | 'cancelled'} [params.event='created']
 * @param {string} [params.whatsappUrl]
 * @param {string} [params.contactUrl]
 * @param {string} [params.supportEmail]
 * @param {string} [params.logoSrc]
 */
export const buildReservationEmailHtml = ({
  reservation = {},
  event = 'created',
  whatsappUrl,
  contactUrl,
  supportEmail,
  logoSrc = `cid:${LOGO_CID}`,
}) => {
  const cfg = EVENT_CONFIG[event] || EVENT_CONFIG.created;
  const code = reservation.reservation_code || '-';
  const safeName = escapeHtml(normalizeCustomerName(reservation.customer_name));
  const support = buildSupportLines({ contactUrl, supportEmail });
  const detailEntries = buildDetailEntries(reservation);

  const replacements = {
    '../assets/logo-white.png': logoSrc,
    '{{ACCENT_COLOR}}': cfg.accentColor,
    '{{PREHEADER}}': escapeHtml(cfg.preheader(code)),
    '{{HEADING}}': cfg.heading,
    '{{CUSTOMER_NAME}}': safeName,
    '{{INTRO}}': cfg.introHtml,
    '{{RESERVATION_CODE}}': escapeHtml(code),
    '{{STATUS_BADGE}}': escapeHtml(reservation.status || cfg.statusBadge),
    '{{DETAILS_ROWS}}': buildDetailsRowsHtml(detailEntries),
    '{{ACTION_BLOCK}}': buildActionBlockHtml(whatsappUrl, event),
    '{{FOOTNOTE}}': cfg.footnote,
    '{{SUPPORT_LINE}}': support.html,
    '{{YEAR}}': String(new Date().getFullYear()),
  };

  // Single-pass replacement ensures placeholders inside user inputs cannot re-expand
  const pattern = /\.\.\/assets\/logo-white\.png|\{\{[A-Z_]+\}\}/g;
  return getRawTemplate().replace(pattern, (token) =>
    Object.prototype.hasOwnProperty.call(replacements, token) ? replacements[token] : token
  );
};

/**
 * Plain-text MIME fallback for reservation notification email
 */
export const buildReservationEmailText = ({
  reservation = {},
  event = 'created',
  whatsappUrl,
  contactUrl,
  supportEmail,
}) => {
  const cfg = EVENT_CONFIG[event] || EVENT_CONFIG.created;
  const name = normalizeCustomerName(reservation.customer_name);
  const code = reservation.reservation_code || '-';
  const support = buildSupportLines({ contactUrl, supportEmail });
  const detailLines = buildDetailEntries(reservation).map(([label, val]) => `- ${label}: ${val}`);

  return [
    'BILIK KUCING — Cat Cafe & Eatery',
    cfg.heading,
    '',
    `Halo, ${name}!`,
    '',
    cfg.introText,
    '',
    `KODE RESERVASI: ${code}`,
    `STATUS: ${reservation.status || cfg.statusBadge}`,
    ...detailLines,
    whatsappUrl && event !== 'cancelled' ? `\nKonfirmasi WhatsApp Admin: ${whatsappUrl}` : null,
    '',
    cfg.footnote,
    '',
    support.text,
    `© ${new Date().getFullYear()} Bilik Kucing. Email ini dikirim otomatis, mohon tidak membalas langsung.`,
  ]
    .filter((line) => line !== null)
    .join('\n');
};
