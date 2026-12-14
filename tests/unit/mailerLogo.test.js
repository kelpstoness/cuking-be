import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/repositories/siteSetting.repository.js', () => ({
  SiteSettingRepository: {
    getFirst: vi.fn(),
  },
}));

import { SiteSettingRepository } from '../../src/repositories/siteSetting.repository.js';
import { resolveEmailLogoUrl } from '../../src/utils/mailer.js';
import { EMAIL_LOGO_URL } from '../../src/templates/otpEmail.template.js';
import { updateSiteSettingsSchema } from '../../src/validations/siteSetting.validation.js';

describe('Dynamic site_settings.logo_url & mailer resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses site_settings.logo_url when configured with a valid HTTP(S) URL', async () => {
    SiteSettingRepository.getFirst.mockResolvedValueOnce({
      logo_url: 'https://res.cloudinary.com/demo/image/upload/v1/brand-logo.png',
    });

    const url = await resolveEmailLogoUrl();
    expect(url).toBe('https://res.cloudinary.com/demo/image/upload/v1/brand-logo.png');
  });

  it('falls back to EMAIL_LOGO_URL when site_settings.logo_url is null, unsafe, or DB fails', async () => {
    SiteSettingRepository.getFirst.mockResolvedValueOnce({ logo_url: null });
    expect(await resolveEmailLogoUrl()).toBe(EMAIL_LOGO_URL);

    SiteSettingRepository.getFirst.mockResolvedValueOnce({ logo_url: 'javascript:alert(1)' });
    expect(await resolveEmailLogoUrl()).toBe(EMAIL_LOGO_URL);

    SiteSettingRepository.getFirst.mockRejectedValueOnce(new Error('DB offline'));
    expect(await resolveEmailLogoUrl()).toBe(EMAIL_LOGO_URL);
  });

  it('prefers explicit HTTP(S) logoUrl override without querying site_settings', async () => {
    const url = await resolveEmailLogoUrl('https://cdn.bilikkucing.com/custom.png');
    expect(url).toBe('https://cdn.bilikkucing.com/custom.png');
    expect(SiteSettingRepository.getFirst).not.toHaveBeenCalled();
  });

  it('validates logo_url in updateSiteSettingsSchema', () => {
    expect(
      updateSiteSettingsSchema.safeParse({
        logo_url: 'https://bilikkucing.com/brand/logo-header-240.webp',
      }).success
    ).toBe(true);
    expect(updateSiteSettingsSchema.safeParse({ logo_url: null }).success).toBe(true);
    expect(updateSiteSettingsSchema.safeParse({ logo_url: '' }).success).toBe(true);
    expect(updateSiteSettingsSchema.safeParse({ logo_url: 'not-a-url' }).success).toBe(false);
  });
});
