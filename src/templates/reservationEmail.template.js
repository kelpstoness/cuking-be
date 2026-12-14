import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { EMAIL_LOGO_URL, escapeHtml } from './otpEmail.template.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATE_PATH = path.resolve(__dirname, 'reservation-email.html');

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const STATUS_CANONICAL_MAP = {
  'menunggu konfirmasi': 'Menunggu Konfirmasi',
  pending: 'Menunggu Konfirmasi',
  dikonfirmasi: 'Dikonfirmasi',
  confirmed: 'Dikonfirmasi',
  dibatalkan: 'Dibatalkan',
  cancelled: 'Dibatalkan',
  canceled: 'Dibatalkan',
  selesai: 'Selesai',
  completed: 'Selesai',
  'tidak hadir': 'Tidak Hadir',
  no_show: 'Tidak Hadir',
};

const EVENT_CONFIG = {
  created: {
    accentColor: '#F9AF56',
    passBorder: '2px dashed #F9AF56',
    pillClass: 'bk-pill-created',
    pillStyle: 'background-color:#FBE6BE; color:#512E2D; border:1px solid #F9AF56;',
    statusIcon: '&#9679;',
    statusLabel: 'Menunggu Konfirmasi',
    codeStyle: '',
    heading: 'Reservasi Meja Diterima!',
    preheader: (code) =>
      `Bukti reservasi meja Bilik Kucing (${code}) berhasil dicatat. Menunggu konfirmasi Admin.`,
    introHtml:
      'Terima kasih sudah melakukan reservasi di <strong>Bilik Kucing Cat Cafe &amp; Eatery</strong>. Permintaan meja Anda telah tercatat dan akan dikonfirmasi tim kami pada jam operasional&nbsp;kafe.',
    introText:
      'Terima kasih sudah melakukan reservasi di Bilik Kucing Cat Cafe & Eatery. Permintaan meja Anda telah tercatat dan akan dikonfirmasi tim kami pada jam operasional kafe.',
    noteTitle: 'Catatan dari Admin',
    footnote:
      'Butuh respon lebih cepat atau ingin mengubah jadwal? Hubungi Admin kami melalui&nbsp;WhatsApp.',
  },
  confirmed: {
    accentColor: '#69B5AB',
    passBorder: '2px solid #69B5AB',
    pillClass: 'bk-pill-confirmed',
    pillStyle: 'background-color:#D6EFEA; color:#1B433E; border:1px solid #69B5AB;',
    statusIcon: '&#10003;',
    statusLabel: 'Dikonfirmasi',
    codeStyle: '',
    heading: 'Reservasi Meja Dikonfirmasi!',
    preheader: (code) =>
      `Kabar baik! Reservasi meja Bilik Kucing (${code}) Anda sudah dikonfirmasi.`,
    introHtml:
      'Kabar baik! Reservasi meja Anda di <strong>Bilik Kucing Cat Cafe &amp; Eatery</strong> sudah dikonfirmasi. Tunjukkan kode di bawah ini saat tiba di&nbsp;kafe:',
    introText:
      'Kabar baik! Reservasi meja Anda di Bilik Kucing Cat Cafe & Eatery sudah dikonfirmasi. Tunjukkan kode di bawah ini saat tiba di kafe:',
    noteTitle: 'Catatan dari Admin',
    footnote:
      'Mohon datang maksimal 15 menit dari jadwal reservasi. Jika berhalangan atau terlambat, kabari Admin melalui&nbsp;WhatsApp.',
  },
  cancelled: {
    accentColor: '#C85A53',
    passBorder: '1px solid #C85A53',
    pillClass: 'bk-pill-cancelled',
    pillStyle: 'background-color:#F8DCD9; color:#6E1F1B; border:1px solid #C85A53;',
    statusIcon: '&#10005;',
    statusLabel: 'Dibatalkan',
    codeStyle: 'text-decoration:line-through; opacity:0.72;',
    heading: 'Reservasi Meja Dibatalkan',
    preheader: (code) =>
      `Pembaruan status: Reservasi meja Bilik Kucing (${code}) telah dibatalkan.`,
    introHtml:
      'Reservasi meja Anda di <strong>Bilik Kucing Cat Cafe &amp; Eatery</strong> dengan kode di bawah ini kini berstatus&nbsp;<strong>Dibatalkan</strong>.',
    introText:
      'Reservasi meja Anda di Bilik Kucing Cat Cafe & Eatery dengan kode di bawah ini kini berstatus Dibatalkan.',
    noteTitle: 'Alasan Pembatalan dari Admin',
    footnote:
      'Jika pembatalan ini tidak sesuai atau Anda ingin memilih jadwal kunjungan baru, silakan buat reservasi ulang atau hubungi&nbsp;Admin.',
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

export const sanitizeUrl = (raw) => {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return /^(https?:\/\/|mailto:)/i.test(trimmed) ? trimmed : '';
};

const extractYmd = (rawDate) => {
  if (!rawDate) return null;

  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    return {
      year: rawDate.getFullYear(),
      month: rawDate.getMonth(),
      day: rawDate.getDate(),
    };
  }

  const str = String(rawDate).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]) - 1,
      day: Number(match[3]),
    };
  }

  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    year: parsed.getFullYear(),
    month: parsed.getMonth(),
    day: parsed.getDate(),
  };
};

export const formatDateId = (rawDate) => {
  if (!rawDate) return '-';
  const ymd = extractYmd(rawDate);
  if (!ymd) return String(rawDate).trim();

  const utcDate = new Date(Date.UTC(ymd.year, ymd.month, ymd.day));
  if (Number.isNaN(utcDate.getTime())) return String(rawDate).trim();
  const dayName = DAYS_ID[utcDate.getUTCDay()];
  const monthName = MONTHS_ID[utcDate.getUTCMonth()];
  return `${dayName}, ${utcDate.getUTCDate()} ${monthName} ${utcDate.getUTCFullYear()}`;
};

export const formatTimeWib = (rawTime) => {
  const clean = String(rawTime || '').trim();
  if (!clean) return '-';
  const stripped = clean.replace(/^(\d{1,2}:\d{2}):\d{2}(\s*wib)?$/i, '$1');
  return /wib$/i.test(stripped) ? stripped : `${stripped} WIB`;
};

export const formatGuestCount = (rawCount) => {
  if (rawCount === null || rawCount === undefined || rawCount === '') return '-';
  const num = Number(rawCount);
  if (!Number.isFinite(num) || num < 1) return '-';
  return `${Math.round(num)} orang`;
};

const resolveStatusLabel = (rawStatus, fallbackLabel) => {
  const key = String(rawStatus || '').trim().toLowerCase();
  if (!key) return fallbackLabel;
  return STATUS_CANONICAL_MAP[key] || fallbackLabel;
};

const formatSeatSummary = (reservation = {}) => {
  const parts = [reservation.table_area, reservation.table_number]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
  return parts.join(', ');
};

export const buildGoogleCalendarUrl = ({ reservation = {}, cafeInfo = {} } = {}) => {
  const ymd = extractYmd(reservation.reservation_date);
  const timeMatch = String(reservation.reservation_time || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})/);
  if (!ymd || !timeMatch) return '';

  const startHour = Number(timeMatch[1]);
  const startMin = Number(timeMatch[2]);
  if (startHour > 23 || startMin > 59) return '';

  const pad = (n) => String(n).padStart(2, '0');
  const datePart = `${ymd.year}${pad(ymd.month + 1)}${pad(ymd.day)}`;
  const startStr = `${datePart}T${pad(startHour)}${pad(startMin)}00`;

  let endStr;
  if (startHour + 2 >= 24) {
    endStr = `${datePart}T235900`;
  } else {
    endStr = `${datePart}T${pad(startHour + 2)}${pad(startMin)}00`;
  }

  const code = reservation.reservation_code || '-';
  const seat = formatSeatSummary(reservation);
  const detailsParts = [
    `Kode Reservasi: ${code}`,
    `Jumlah Tamu: ${formatGuestCount(reservation.guest_count)}`,
    seat ? `Meja: ${seat}` : null,
  ].filter(Boolean);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Reservasi Bilik Kucing (${code})`,
    dates: `${startStr}/${endStr}`,
    ctz: 'Asia/Jakarta',
    details: detailsParts.join(' | '),
    location:
      (typeof cafeInfo?.address === 'string' && cafeInfo.address.trim()) ||
      'Bilik Kucing Cat Cafe & Eatery',
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

const buildCoreDetailEntries = (reservation = {}) => {
  const entries = [
    ['Tanggal', formatDateId(reservation.reservation_date), true],
    ['Jam', formatTimeWib(reservation.reservation_time), true],
    ['Jumlah Tamu', formatGuestCount(reservation.guest_count), false],
  ];

  const seatSummary = formatSeatSummary(reservation);
  if (seatSummary) {
    entries.push(['Meja', seatSummary, false]);
  }

  return entries;
};

const buildDetailsRowsHtml = (entries) => {
  return entries
    .map(([label, value, wrapNoLink], index) => {
      const borderStyle = index === entries.length - 1 ? '' : 'border-bottom:1px solid #DED5BF;';
      const escapedValue = escapeHtml(String(value));
      const renderedValue = wrapNoLink
        ? `<span class="bk-no-link">${escapedValue}</span>`
        : escapedValue;
      return [
        '<tr>',
        `<td class="bk-detail-row bk-muted" width="38%" style="padding:12px 0; ${borderStyle} font-family:'Noto Sans', Arial, sans-serif; font-size:14px; font-weight:500; color:#7A5A58; vertical-align:top;">${escapeHtml(label)}</td>`,
        `<td class="bk-detail-row bk-text" width="62%" style="padding:12px 0; ${borderStyle} font-family:'Noto Sans', Arial, sans-serif; font-size:14px; font-weight:700; color:#512E2D; text-align:right; vertical-align:top; overflow-wrap:break-word; word-break:break-word;">${renderedValue}</td>`,
        '</tr>',
      ].join('');
    })
    .join('\n');
};

const buildNoteBandHtml = ({ title, text, accentBorderColor = '#DED5BF' }) => {
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!clean) return '';

  return `
              <table role="presentation" class="bk-note-band" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:16px; background-color:#FAF8F1; border-top:2px solid ${accentBorderColor}; border-bottom:1px solid #DED5BF;">
                <tr>
                  <td style="padding:14px 16px;">
                    <div class="bk-text" style="font-family:'Noto Sans', Arial, sans-serif; font-size:12px; font-weight:700; letter-spacing:0.6px; text-transform:uppercase; color:#512E2D; margin-bottom:6px;">
                      ${escapeHtml(title)}
                    </div>
                    <p class="bk-text" style="margin:0; font-family:'Noto Sans', Arial, sans-serif; font-size:14px; font-weight:400; line-height:1.6; color:#512E2D; text-align:left; overflow-wrap:break-word; word-break:break-word;">
                      ${escapeHtml(clean)}
                    </p>
                  </td>
                </tr>
              </table>`;
};

const buildLocationBlockHtml = ({ cafeInfo, event }) => {
  if (event !== 'confirmed' || !cafeInfo) return '';
  const address = typeof cafeInfo.address === 'string' ? cafeInfo.address.trim() : '';
  const openingHours =
    typeof cafeInfo.openingHours === 'string' ? cafeInfo.openingHours.trim() : '';
  if (!address && !openingHours) return '';

  return `
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:16px;">
                <tr>
                  <td class="bk-divider" style="border-top:1px solid #DED5BF; padding-top:16px;">
                    <div class="bk-muted" style="font-family:'Noto Sans', Arial, sans-serif; font-size:12px; font-weight:700; letter-spacing:0.6px; text-transform:uppercase; color:#7A5A58; margin-bottom:6px;">
                      Lokasi Kafe
                    </div>
                    ${
                      address
                        ? `<p class="bk-text" style="margin:0 0 4px 0; font-family:'Noto Sans', Arial, sans-serif; font-size:14px; font-weight:600; line-height:1.55; color:#512E2D;"><span class="bk-no-link">${escapeHtml(address)}</span></p>`
                        : ''
                    }
                    ${
                      openingHours
                        ? `<p class="bk-muted" style="margin:0; font-family:'Noto Sans', Arial, sans-serif; font-size:14px; font-weight:400; line-height:1.55; color:#7A5A58;">Jam Buka: <span class="bk-no-link">${escapeHtml(openingHours)}</span></p>`
                        : ''
                    }
                  </td>
                </tr>
              </table>`;
};

const buildPrimaryButtonHtml = ({ href, label }) => {
  const safeUrl = sanitizeUrl(href);
  if (!safeUrl) return '';
  const escapedUrl = escapeHtml(safeUrl);
  const escapedLabel = escapeHtml(label);

  return `
                    <!--[if mso]>
                    <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${escapedUrl}" style="height:46px;v-text-anchor:middle;width:290px;" arcsize="50%" strokecolor="#512E2D" fillcolor="#512E2D">
                      <w:anchorlock/>
                      <center style="color:#F4F1E5;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;">
                        ${escapedLabel}
                      </center>
                    </v:roundrect>
                    <![endif]-->
                    <!--[if !mso]><!-->
                    <a href="${escapedUrl}" target="_blank" rel="noopener noreferrer" class="bk-cta-btn" style="display:inline-block; background-color:#512E2D; color:#F4F1E5; font-family:'Fredoka', 'Trebuchet MS', Arial, sans-serif; font-size:15px; font-weight:600; line-height:20px; text-decoration:none; padding:13px 28px; border-radius:999px;">
                      ${escapedLabel}
                    </a>
                    <!--<![endif]-->`;
};

const buildSecondaryLinkHtml = ({ href, label }) => {
  const safeUrl = sanitizeUrl(href);
  if (!safeUrl) return '';

  return `
                    <div style="margin-top:6px;">
                      <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="bk-secondary-link" style="display:inline-block; padding:12px 16px; font-family:'Noto Sans', Arial, sans-serif; font-size:14px; font-weight:600; line-height:20px; color:#512E2D; text-decoration:underline;">
                        ${escapeHtml(label)}
                      </a>
                    </div>`;
};

const buildActionBlockHtml = ({ event, whatsappUrl, cafeInfo, bookingUrl, calendarUrl }) => {
  const safeWaUrl = sanitizeUrl(whatsappUrl);
  const safeMapsUrl = sanitizeUrl(cafeInfo?.googleMapsUrl);
  const safeBookingUrl = sanitizeUrl(bookingUrl);
  const safeCalUrl = sanitizeUrl(calendarUrl);

  let primary = null;
  const secondaries = [];

  if (event === 'confirmed') {
    if (safeMapsUrl) {
      primary = { href: safeMapsUrl, label: 'Buka Lokasi di Google Maps' };
      if (safeCalUrl) {
        secondaries.push({ href: safeCalUrl, label: 'Tambah ke Google Calendar' });
      }
      if (safeWaUrl) {
        secondaries.push({ href: safeWaUrl, label: 'Ubah Jadwal via WhatsApp' });
      }
    } else if (safeWaUrl) {
      primary = { href: safeWaUrl, label: 'Ubah Jadwal via WhatsApp' };
      if (safeCalUrl) {
        secondaries.push({ href: safeCalUrl, label: 'Tambah ke Google Calendar' });
      }
    } else if (safeCalUrl) {
      primary = { href: safeCalUrl, label: 'Tambah ke Google Calendar' };
    }
  } else if (event === 'cancelled') {
    if (safeBookingUrl) {
      primary = { href: safeBookingUrl, label: 'Buat Reservasi Baru' };
      if (safeWaUrl) {
        secondaries.push({ href: safeWaUrl, label: 'Tanya Admin via WhatsApp' });
      }
    } else if (safeWaUrl) {
      primary = { href: safeWaUrl, label: 'Tanya Admin via WhatsApp' };
    }
  } else if (safeWaUrl) {
    primary = { href: safeWaUrl, label: 'Konfirmasi Cepat via WhatsApp' };
  }

  if (!primary) return '';

  return `
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;">
                <tr>
                  <td align="center">
                    ${buildPrimaryButtonHtml(primary)}
                    ${secondaries.map((sec) => buildSecondaryLinkHtml(sec)).join('')}
                  </td>
                </tr>
              </table>`;
};

const buildSupportLines = ({ contactUrl, supportEmail } = {}) => {
  const safeSupportEmail = typeof supportEmail === 'string' ? supportEmail.trim() : '';
  const safeContactUrl = sanitizeUrl(contactUrl);

  if (safeSupportEmail) {
    const escapedEmail = escapeHtml(safeSupportEmail);
    return {
      html: `Butuh bantuan? Hubungi tim Bilik Kucing di <a href="mailto:${escapedEmail}" class="bk-link" style="color:#512E2D; font-weight:600; text-decoration:underline;">${escapedEmail}</a>.`,
      text: `Butuh bantuan? Hubungi tim Bilik Kucing di ${safeSupportEmail}`,
    };
  }
  if (safeContactUrl) {
    const escapedUrl = escapeHtml(safeContactUrl);
    return {
      html: `Butuh bantuan? Hubungi tim Bilik Kucing melalui <a href="${escapedUrl}" class="bk-link" style="color:#512E2D; font-weight:600; text-decoration:underline;">halaman kontak resmi kami</a>.`,
      text: `Butuh bantuan? Hubungi tim Bilik Kucing melalui ${safeContactUrl}`,
    };
  }
  return {
    html: 'Butuh bantuan? Hubungi tim Bilik Kucing melalui halaman kontak resmi kami.',
    text: 'Butuh bantuan? Hubungi tim Bilik Kucing melalui halaman kontak resmi kami.',
  };
};

const resolveCopyVariant = ({ cfg, event, cancelledBy }) => {
  if (event === 'cancelled' && cancelledBy === 'user') {
    return {
      introHtml:
        'Permintaan pembatalan reservasi meja Anda di <strong>Bilik Kucing Cat Cafe &amp; Eatery</strong> telah kami proses. Kode di bawah ini kini berstatus&nbsp;<strong>Dibatalkan</strong>.',
      introText:
        'Permintaan pembatalan reservasi meja Anda di Bilik Kucing Cat Cafe & Eatery telah kami proses. Kode di bawah ini kini berstatus Dibatalkan.',
      footnote:
        'Ingin berkunjung di hari lain? Anda dapat membuat reservasi baru kapan saja melalui situs Bilik&nbsp;Kucing.',
      showAdminNote: false,
    };
  }

  return {
    introHtml: cfg.introHtml,
    introText: cfg.introText,
    footnote: cfg.footnote,
    showAdminNote: true,
  };
};

export const getReservationEmailSubject = ({ event = 'created', reservationCode }) => {
  const code = reservationCode || '-';
  if (event === 'confirmed') {
    return `Reservasi Meja Dikonfirmasi (${code}) | Bilik Kucing`;
  }
  if (event === 'cancelled') {
    return `Reservasi Meja Dibatalkan (${code}) | Bilik Kucing`;
  }
  return `Bukti Reservasi Meja (${code}) | Bilik Kucing`;
};

/**
 * Render reservation-email.html with safe single-pass replacement, HTML escaping, and CID logo
 * @param {object} params
 * @param {object} params.reservation
 * @param {'created' | 'confirmed' | 'cancelled'} [params.event='created']
 * @param {'admin' | 'user'} [params.cancelledBy='admin']
 * @param {string | null} [params.whatsappUrl]
 * @param {object} [params.cafeInfo]
 * @param {string} [params.bookingUrl]
 * @param {string} [params.contactUrl]
 * @param {string} [params.supportEmail]
 * @param {string} [params.logoSrc]
 */
export const buildReservationEmailHtml = ({
  reservation = {},
  event = 'created',
  cancelledBy = 'admin',
  whatsappUrl,
  cafeInfo,
  bookingUrl,
  contactUrl,
  supportEmail,
  logoSrc = EMAIL_LOGO_URL,
}) => {
  const cfg = EVENT_CONFIG[event] || EVENT_CONFIG.created;
  const copy = resolveCopyVariant({ cfg, event, cancelledBy });
  const code = reservation.reservation_code || '-';
  const safeName = escapeHtml(normalizeCustomerName(reservation.customer_name));
  const statusLabel = resolveStatusLabel(reservation.status, cfg.statusLabel);
  const support = buildSupportLines({ contactUrl, supportEmail });
  const detailEntries = buildCoreDetailEntries(reservation);
  const calendarUrl =
    event === 'confirmed' ? buildGoogleCalendarUrl({ reservation, cafeInfo }) : '';

  const statusPillHtml = `<span class="${cfg.pillClass}" style="display:inline-block; ${cfg.pillStyle} font-family:'Noto Sans', Arial, sans-serif; font-size:13px; font-weight:700; padding:5px 14px; border-radius:999px;"><span aria-hidden="true">${cfg.statusIcon}</span> ${escapeHtml(statusLabel)}</span>`;

  const adminNoteBlock = copy.showAdminNote
    ? buildNoteBandHtml({
        title: cfg.noteTitle,
        text: reservation.admin_notes,
        accentBorderColor: cfg.accentColor,
      })
    : '';

  const specialRequestBlock = buildNoteBandHtml({
    title: 'Catatan Khusus Anda',
    text: reservation.special_requests,
    accentBorderColor: '#DED5BF',
  });

  const locationBlock = buildLocationBlockHtml({ cafeInfo, event });
  const actionBlock = buildActionBlockHtml({
    event,
    whatsappUrl,
    cafeInfo,
    bookingUrl,
    calendarUrl,
  });

  const replacements = {
    '../assets/logo-white.png': logoSrc,
    '{{ACCENT_COLOR}}': cfg.accentColor,
    '{{PASS_BORDER}}': cfg.passBorder,
    '{{PREHEADER}}': escapeHtml(cfg.preheader(code)),
    '{{HEADING}}': cfg.heading,
    '{{CUSTOMER_NAME}}': safeName,
    '{{INTRO}}': copy.introHtml,
    '{{RESERVATION_CODE}}': escapeHtml(code),
    '{{CODE_STYLE}}': cfg.codeStyle,
    '{{STATUS_PILL_HTML}}': statusPillHtml,
    '{{ADMIN_NOTE_BLOCK}}': adminNoteBlock,
    '{{DETAILS_ROWS}}': buildDetailsRowsHtml(detailEntries),
    '{{SPECIAL_REQUEST_BLOCK}}': specialRequestBlock,
    '{{LOCATION_BLOCK}}': locationBlock,
    '{{ACTION_BLOCK}}': actionBlock,
    '{{FOOTNOTE}}': copy.footnote,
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
  cancelledBy = 'admin',
  whatsappUrl,
  cafeInfo,
  bookingUrl,
  contactUrl,
  supportEmail,
}) => {
  const cfg = EVENT_CONFIG[event] || EVENT_CONFIG.created;
  const copy = resolveCopyVariant({ cfg, event, cancelledBy });
  const name = normalizeCustomerName(reservation.customer_name);
  const code = reservation.reservation_code || '-';
  const statusLabel = resolveStatusLabel(reservation.status, cfg.statusLabel);
  const support = buildSupportLines({ contactUrl, supportEmail });
  const detailLines = buildCoreDetailEntries(reservation).map(
    ([label, val]) => `- ${label}: ${val}`
  );

  const noteLines = [];
  if (copy.showAdminNote && reservation.admin_notes) {
    noteLines.push(`- ${cfg.noteTitle}: ${String(reservation.admin_notes).trim()}`);
  }
  if (reservation.special_requests) {
    noteLines.push(`- Catatan Khusus: ${String(reservation.special_requests).trim()}`);
  }

  const locationLines = [];
  if (event === 'confirmed' && cafeInfo) {
    if (cafeInfo.address) locationLines.push(`Lokasi Kafe: ${String(cafeInfo.address).trim()}`);
    if (cafeInfo.openingHours) {
      locationLines.push(`Jam Buka: ${String(cafeInfo.openingHours).trim()}`);
    }
    const safeMapsUrl = sanitizeUrl(cafeInfo.googleMapsUrl);
    if (safeMapsUrl) locationLines.push(`Google Maps: ${safeMapsUrl}`);
  }

  const safeWaUrl = sanitizeUrl(whatsappUrl);
  const safeBookingUrl = sanitizeUrl(bookingUrl);
  const safeCalUrl =
    event === 'confirmed' ? sanitizeUrl(buildGoogleCalendarUrl({ reservation, cafeInfo })) : '';

  const actionLines = [];
  if (event === 'cancelled') {
    if (safeBookingUrl) actionLines.push(`Buat Reservasi Baru: ${safeBookingUrl}`);
    if (safeWaUrl) actionLines.push(`Tanya Admin via WhatsApp: ${safeWaUrl}`);
  } else if (event === 'confirmed') {
    if (safeCalUrl) actionLines.push(`Tambah ke Google Calendar: ${safeCalUrl}`);
    if (safeWaUrl) actionLines.push(`Ubah Jadwal via WhatsApp: ${safeWaUrl}`);
  } else if (safeWaUrl) {
    actionLines.push(`Konfirmasi Cepat via WhatsApp: ${safeWaUrl}`);
  }

  return [
    'BILIK KUCING | Cat Cafe & Eatery',
    cfg.heading,
    '',
    `Halo, ${name}!`,
    '',
    copy.introText,
    '',
    `KODE RESERVASI: ${code}`,
    `STATUS: ${statusLabel}`,
    ...detailLines,
    ...noteLines,
    locationLines.length > 0 ? `\n${locationLines.join('\n')}` : null,
    actionLines.length > 0 ? `\n${actionLines.join('\n')}` : null,
    '',
    copy.footnote.replace(/&nbsp;/g, ' '),
    '',
    support.text,
    `© ${new Date().getFullYear()} Bilik Kucing. Email ini dikirim otomatis, mohon tidak membalas langsung.`,
  ]
    .filter((line) => line !== null)
    .join('\n');
};
