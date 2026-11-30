import { describe, expect, it } from 'vitest';
import { brandTrick, punyDecode, skeleton, unicodeHost } from './brands';

describe('brand impersonation in an address', () => {
  it('leaves the brands’ own addresses alone, on any country ending or service domain', () => {
    for (const h of ['www.microsoft.com', 'login.microsoftonline.com', 'google.de', 'amazon.co.jp', 'shopee.com.br', 'googleapis.com', 'cloud.microsoft', 'klikbca.com', 'm.facebook.com', 'cdninstagram.com']) {
      expect(brandTrick(h), h).toBeNull();
    }
  });

  it('catches near-copies of a brand (typosquatting)', () => {
    expect(brandTrick('rnicrosoft.com')).toMatchObject({ kind: 'lookalike', brand: { name: 'Microsoft' } });
    expect(brandTrick('paypa1.com')).toMatchObject({ kind: 'lookalike', brand: { name: 'PayPal' } });
    expect(brandTrick('netfliix.com')).toMatchObject({ kind: 'lookalike', brand: { name: 'Netflix' } });
  });

  it('catches the brand’s name inside someone else’s address (combosquatting)', () => {
    expect(brandTrick('paypal-secure-login.com')).toMatchObject({ kind: 'in_host', brand: { name: 'PayPal' } });
    expect(brandTrick('microsoft.com.verify-account.top')).toMatchObject({ kind: 'in_host', brand: { name: 'Microsoft' } });
    expect(brandTrick('klikbca-promo.xyz')).toMatchObject({ kind: 'in_host', brand: { name: 'BCA' } });
  });

  it('doesn’t match a brand word hidden inside an unrelated word', () => {
    expect(brandTrick('hicloudcam.com')).toBeNull();
    expect(brandTrick('fabric-store.com')).toBeNull();
  });

  it('decodes punycode and catches other-alphabet letters spelling a brand (homographs)', () => {
    expect(punyDecode('80ak6aa92e')).toBe('аррӏе');
    expect(unicodeHost('xn--80ak6aa92e.com')).toBe('аррӏе.com');
    expect(skeleton('аррӏе')).toBe('apple');
    expect(brandTrick('xn--80ak6aa92e.com')).toMatchObject({ kind: 'homograph', brand: { name: 'Apple' } });
    expect(punyDecode('mnchen-3ya')).toBe('münchen');
  });
});
