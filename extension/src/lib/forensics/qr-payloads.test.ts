import { describe, expect, it } from 'vitest';
import { classifyQr, qrLab } from './qr';

const ids = (data: string) => qrLab(data, [])?.hints.map((h) => h.id) ?? [];

describe('what else a QR code can make a phone do', () => {
  it('a crypto payment request, as a link or a bare address', () => {
    expect(classifyQr('bitcoin:bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq?amount=0.1')).toMatchObject({ kind: 'crypto', coin: 'bitcoin' });
    expect(classifyQr('0x52908400098527886E0F7030069857D2E4169EE7')).toMatchObject({ kind: 'crypto', coin: 'ethereum' });
    expect(ids('TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE')).toEqual(['qr_crypto']);
  });

  it('a text message, a phone call, a Wi-Fi network', () => {
    expect(classifyQr('SMSTO:+628123456789:REG PROMO')).toMatchObject({ kind: 'sms', to: '628123456789' });
    expect(ids('sms:+628123456789?body=YES')).toEqual(['qr_sms']);
    expect(classifyQr('tel:+62 21 555 0100')).toMatchObject({ kind: 'tel', number: '62215550100' });
    expect(ids('tel:+62215550100')).toEqual([]);
    expect(classifyQr(String.raw`WIFI:T:nopass;S:Free\;Airport WiFi;;`)).toMatchObject({ kind: 'wifi', ssid: 'Free;Airport WiFi', open: true });
    expect(ids('WIFI:T:nopass;S:Free WiFi;;')).toEqual(['qr_wifi']);
    expect(ids('WIFI:T:WPA;S:Home;P:secret;;')).toEqual([]);
  });

  it('a script or app command instead of a website', () => {
    expect(ids('javascript:alert(1)')).toEqual(['qr_script']);
    expect(ids('intent://scan/#Intent;scheme=zxing;end')).toEqual(['qr_script']);
  });

  it('plain text stays plain', () => {
    expect(classifyQr('Table 12')).toMatchObject({ kind: 'text' });
  });
});
