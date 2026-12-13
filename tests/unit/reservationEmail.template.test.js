import { describe, it, expect } from 'vitest';
import {
  buildReservationEmailHtml,
  buildReservationEmailText,
  getReservationEmailSubject,
} from '../../src/templates/reservationEmail.template.js';

describe('Reservation Email Template (Design, Hardening & Plain-Text)', () => {
  const baseReservation = {
    reservation_code: 'RSV-2026-A1B2',
    customer_name: 'Nadia Putri',
    reservation_date: '2026-12-20',
    reservation_time: '14:00',
    guest_count: 3,
    table_area: 'Catroom Area',
    special_requests: 'Dekat jendela ya',
  };

  it('escapes user inputs, prevents placeholder injection, and renders created receipt with WA CTA', () => {
    const html = buildReservationEmailHtml({
      reservation: {
        ...baseReservation,
        customer_name: '<b>{{RESERVATION_CODE}}</b> & Nadia',
        special_requests: '<script>alert(1)</script>',
      },
      event: 'created',
      whatsappUrl: 'https://wa.me/6281234567890?text=Halo%20Admin',
    });

    expect(html).toContain('&lt;b&gt;{{RESERVATION_CODE}}&lt;/b&gt; &amp; Nadia');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<b>RSV-2026-A1B2</b>');
    expect(html).toContain('border-bottom:5px solid #F9AF56;');
    expect(html).toContain('cid:bilik-kucing-logo');
    expect(html).toContain('RSV-2026-A1B2');
    expect(html).toContain('14:00 WIB');
    expect(html).toContain('3 orang');
    expect(html).toContain('Hubungi Admin via WhatsApp');
    expect(html).toContain('https://wa.me/6281234567890?text=Halo%20Admin');
  });

  it('renders confirmed status with #69B5AB accent, table_number, and admin_notes', () => {
    const html = buildReservationEmailHtml({
      reservation: {
        ...baseReservation,
        status: 'Dikonfirmasi',
        table_number: 'Meja 04',
        admin_notes: 'Sudah kami siapkan di sudut tenang.',
      },
      event: 'confirmed',
      whatsappUrl: 'https://wa.me/6281234567890',
    });

    expect(getReservationEmailSubject({ event: 'confirmed', reservationCode: 'RSV-2026-A1B2' })).toBe(
      'Reservasi Meja Dikonfirmasi (RSV-2026-A1B2) — Bilik Kucing'
    );
    expect(html).toContain('border-bottom:5px solid #69B5AB;');
    expect(html).toContain('Reservasi Meja Dikonfirmasi!');
    expect(html).toContain('Meja 04');
    expect(html).toContain('Sudah kami siapkan di sudut tenang.');
  });

  it('renders cancelled status with #FFB5A9 accent and omits WhatsApp CTA button', () => {
    const html = buildReservationEmailHtml({
      reservation: {
        ...baseReservation,
        status: 'Dibatalkan',
      },
      event: 'cancelled',
      whatsappUrl: 'https://wa.me/6281234567890',
    });

    expect(html).toContain('border-bottom:5px solid #FFB5A9;');
    expect(html).toContain('Reservasi Meja Dibatalkan');
    expect(html).not.toContain('Hubungi Admin via WhatsApp');
  });

  it('buildReservationEmailText builds clean plain-text MIME fallback', () => {
    const text = buildReservationEmailText({
      reservation: {
        ...baseReservation,
        table_number: 'Meja 04',
      },
      event: 'confirmed',
      whatsappUrl: 'https://wa.me/6281234567890',
    });

    expect(text).toContain('BILIK KUCING');
    expect(text).toContain('KODE RESERVASI: RSV-2026-A1B2');
    expect(text).toContain('- Jam: 14:00 WIB');
    expect(text).toContain('- Nomor Meja: Meja 04');
    expect(text).toContain('https://wa.me/6281234567890');
  });
});
