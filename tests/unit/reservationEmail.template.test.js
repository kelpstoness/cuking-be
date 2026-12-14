import { describe, it, expect } from 'vitest';
import {
  buildGoogleCalendarUrl,
  buildReservationEmailHtml,
  buildReservationEmailText,
  formatDateId,
  formatGuestCount,
  formatTimeWib,
  getReservationEmailSubject,
  sanitizeUrl,
} from '../../src/templates/reservationEmail.template.js';

describe('Reservation Email Template (Round 2 Critique Fixes & Hardening)', () => {
  const baseReservation = {
    reservation_code: 'RSV-2026-A1B2',
    customer_name: 'Nadia Putri',
    reservation_date: '2026-12-20',
    reservation_time: '14:00:00',
    guest_count: 3,
    table_area: 'Catroom Area',
    special_requests: 'Dekat jendela ya',
  };

  it('formats Indonesian local dates, trims seconds, validates guest_count, and blocks unsafe URLs', () => {
    expect(formatDateId('2026-12-20')).toBe('Minggu, 20 Desember 2026');
    expect(formatDateId(new Date(2026, 11, 20, 0, 0, 0))).toBe('Minggu, 20 Desember 2026');
    expect(formatTimeWib('14:00:00')).toBe('14:00 WIB');
    expect(formatGuestCount(0)).toBe('-');
    expect(formatGuestCount(null)).toBe('-');
    expect(formatGuestCount(4)).toBe('4 orang');
    expect(sanitizeUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeUrl('https://bilikkucing.com/reservasi')).toBe('https://bilikkucing.com/reservasi');
  });

  it('fixes Samsung Mail CTA CSS, Outlook 96 DPI, status icon a11y, semantic <code>, and 14px created pass', () => {
    const html = buildReservationEmailHtml({
      reservation: {
        ...baseReservation,
        customer_name: '<b>{{RESERVATION_CODE}}</b> & Nadia',
        special_requests: '<script>alert(1)</script>',
      },
      event: 'created',
      whatsappUrl: 'https://wa.me/6281234567890?text=Halo%20Admin',
      supportEmail: 'halo@bilikkucing.com',
    });

    expect(html).toContain('&lt;b&gt;{{RESERVATION_CODE}}&lt;/b&gt; &amp; Nadia');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<b>RSV-2026-A1B2</b>');
    expect(html).not.toContain('—');
    expect(html).not.toContain('&mdash;');
    expect(html).toContain('#MessageViewBody .bk-no-link a {');
    expect(html).not.toMatch(/#MessageViewBody\s+a\s*\{/);
    expect(html).toContain('<o:PixelsPerInch>96</o:PixelsPerInch>');
    expect(html).toContain('border-bottom-color: #4D3432 !important;');
    expect(html).toContain('<span aria-hidden="true">&#9679;</span>');
    expect(html).toContain('<code class="bk-res-code"');
    expect(html).toContain('jam operasional&nbsp;kafe.');
    expect(html).toContain('Konfirmasi Cepat via WhatsApp');
    expect(html).toContain('mailto:halo@bilikkucing.com');
    expect(html).toContain('https://bilikkucing.com/brand/logo-header-240.webp');
    expect(html).not.toContain('cid:');
  });

  it('renders confirmed pass with Maps CTA, Google Calendar link, shortened WA link, and location block', () => {
    const calUrl = buildGoogleCalendarUrl({
      reservation: { ...baseReservation, table_number: 'Meja 04' },
      cafeInfo: { address: 'Jl. Kucing Bahagia No. 12, Bandung' },
    });
    expect(calUrl).toContain('https://calendar.google.com/calendar/render?');
    expect(calUrl).toContain('dates=20261220T140000%2F20261220T160000');
    expect(calUrl).toContain('ctz=Asia%2FJakarta');

    const html = buildReservationEmailHtml({
      reservation: {
        ...baseReservation,
        status: 'Dikonfirmasi',
        table_number: 'Meja 04',
        admin_notes: 'Sudah kami siapkan di sudut tenang.',
      },
      event: 'confirmed',
      whatsappUrl: 'https://wa.me/6281234567890?text=Ubah',
      cafeInfo: {
        address: 'Jl. Kucing Bahagia No. 12, Bandung',
        openingHours: 'Setiap hari, 10:00 - 21:00 WIB',
        googleMapsUrl: 'https://maps.google.com/?q=Bilik+Kucing',
      },
    });

    expect(getReservationEmailSubject({ event: 'confirmed', reservationCode: 'RSV-2026-A1B2' })).toBe(
      'Reservasi Meja Dikonfirmasi (RSV-2026-A1B2) | Bilik Kucing'
    );
    expect(html).toContain('border-bottom:5px solid #69B5AB;');
    expect(html).toContain('Catroom Area, Meja 04');
    expect(html).toContain('Lokasi Kafe');
    expect(html).toContain('Buka Lokasi di Google Maps');
    expect(html).toContain('Tambah ke Google Calendar');
    expect(html).toContain('Ubah Jadwal via WhatsApp');
    expect(html).toContain('https://calendar.google.com/calendar/render?');
  });

  it('separates admin cancel vs user self-cancel so old admin_notes are hidden on self-cancel', () => {
    const adminCancelledHtml = buildReservationEmailHtml({
      reservation: {
        ...baseReservation,
        status: 'Dibatalkan',
        admin_notes: 'Slot catroom pada jam tersebut penuh.',
      },
      event: 'cancelled',
      cancelledBy: 'admin',
      whatsappUrl: 'https://wa.me/6281234567890?text=Tanya',
      bookingUrl: 'https://bilikkucing.com/reservasi',
    });

    expect(adminCancelledHtml).toContain('border-bottom:5px solid #C85A53;');
    expect(adminCancelledHtml).toContain('text-decoration:line-through;');
    expect(adminCancelledHtml).toContain('Alasan Pembatalan dari Admin');
    expect(adminCancelledHtml).toContain('Slot catroom pada jam tersebut penuh.');
    expect(adminCancelledHtml).toContain('Buat Reservasi Baru');

    const userCancelledHtml = buildReservationEmailHtml({
      reservation: {
        ...baseReservation,
        status: 'Dibatalkan',
        admin_notes: 'Meja pojok sudah disiapkan sebelumnya.',
      },
      event: 'cancelled',
      cancelledBy: 'user',
      bookingUrl: 'https://bilikkucing.com/reservasi',
    });

    expect(userCancelledHtml).toContain('Permintaan pembatalan reservasi meja Anda');
    expect(userCancelledHtml).not.toContain('Alasan Pembatalan dari Admin');
    expect(userCancelledHtml).not.toContain('Meja pojok sudah disiapkan sebelumnya.');
  });

  it('buildReservationEmailText places admin_notes before special_requests and includes calendar & maps', () => {
    const text = buildReservationEmailText({
      reservation: {
        ...baseReservation,
        table_number: 'Meja 04',
        admin_notes: 'Meja pojok siap.',
      },
      event: 'confirmed',
      whatsappUrl: 'https://wa.me/6281234567890',
      cafeInfo: {
        address: 'Jl. Kucing Bahagia No. 12, Bandung',
        googleMapsUrl: 'https://maps.google.com/?q=Bilik+Kucing',
      },
    });

    expect(text).toContain('BILIK KUCING | Cat Cafe & Eatery');
    expect(text).not.toContain('—');
    expect(text.indexOf('- Catatan dari Admin:')).toBeLessThan(text.indexOf('- Catatan Khusus:'));
    expect(text).toContain('\n\nLokasi Kafe: Jl. Kucing Bahagia No. 12, Bandung');
    expect(text).toContain('Tambah ke Google Calendar: https://calendar.google.com/calendar/render?');
    expect(text).toContain('Ubah Jadwal via WhatsApp: https://wa.me/6281234567890');
  });
});
