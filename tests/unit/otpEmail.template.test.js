import { describe, it, expect } from 'vitest';
import {
  buildOtpEmailHtml,
  buildOtpEmailText,
  escapeHtml,
} from '../../src/templates/otpEmail.template.js';

describe('OTP Email Template (Hardening, Copy & Plain-Text)', () => {
  it('escapeHtml should neutralize special HTML characters', () => {
    expect(escapeHtml('<script>alert("x")</script> & \'test\'')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;test&#39;'
    );
  });

  it('should escape fullName, prevent {{OTP}} injection, and expose verify_email OTP in preheader', () => {
    const html = buildOtpEmailHtml({
      fullName: '<b>{{OTP}}</b> & Nadia',
      otp: '482910',
      purpose: 'verify_email',
      expiresMinutes: 10,
    });

    expect(html).toContain('&lt;b&gt;{{OTP}}&lt;/b&gt; &amp; Nadia');
    expect(html).not.toContain('<b>482910</b>');
    expect(html).toContain('aria-label="4 8 2 9 1 0"');
    expect(html).toContain('>482910</span>');
    expect(html).toContain('Kode OTP verifikasi Bilik Kucing Anda: 482910');
    expect(html).toContain('https://bilikkucing.com/brand/logo-header-240.webp');
    expect(html).not.toContain('cid:');
    expect(html).toContain('border-bottom:5px solid #FFB5A9;');
  });

  it('should hide raw OTP from reset_password preheader, use #F9AF56 accent, and normalize blank name', () => {
    const html = buildOtpEmailHtml({
      fullName: '   ',
      otp: '991122',
      purpose: 'reset_password',
      expiresMinutes: 15,
      contactUrl: 'https://bilikkucing.com/kontak',
    });

    expect(html).toContain('Halo, <strong>Sahabat Bilik Kucing</strong>!');
    expect(html).toContain('border-bottom:5px solid #F9AF56;');
    expect(html).toContain('Buka email ini untuk melihat kode OTP atur ulang kata sandi');
    expect(html).not.toContain('kata sandi Bilik Kucing Anda: 991122');
    expect(html).toContain('aria-label="9 9 1 1 2 2"');
    expect(html).toContain('href="https://bilikkucing.com/kontak"');
  });

  it('buildOtpEmailText should generate a clean plain-text MIME fallback', () => {
    const text = buildOtpEmailText({
      fullName: 'Nadia',
      otp: '123456',
      purpose: 'verify_email',
      expiresMinutes: 10,
    });

    expect(text).toContain('BILIK KUCING');
    expect(text).toContain('Halo, Nadia!');
    expect(text).toContain('KODE OTP ANDA: 123456');
    expect(text).toContain('10 menit');
    expect(text).toContain('Email ini dikirim otomatis, mohon tidak membalas langsung.');
  });
});
