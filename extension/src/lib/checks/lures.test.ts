import { describe, expect, it } from 'vitest';
import { linksIn, luresIn } from './lures';

const ids = (t: string) => luresIn(t).map((l) => l.id);

describe('what a scam message asks for', () => {
  it('finds the classic lures', () => {
    expect(ids('WINNER!! You have won a £900 prize. Claim now: call 09061701461')).toEqual(expect.arrayContaining(['prize', 'premium_reply']));
    expect(ids('Your parcel is held. Pay the unpaid delivery fee to redeliver: dhl-redelivery.top')).toEqual(expect.arrayContaining(['fee_lure', 'risky_link']));
    expect(ids('Kirim kode OTP yang masuk ke HP kamu ya')).toEqual(['asks_code']);
    expect(ids('Buy 3 Google Play cards and send me the codes')).toContain('odd_payment');
    expect(ids('Your account has been suspended. Verify at bit.ly/abc123')).toEqual(expect.arrayContaining(['account_threat', 'short_link']));
    expect(ids('Text WIN to 87121 to receive entry')).toContain('premium_reply');
  });

  it('leaves ordinary messages alone', () => {
    for (const t of ['You won’t believe what happened today', "you won't be late, right?", 'See you at 7, my email is ana@hotmail.com', 'The package arrived, thanks!', 'Meeting moved to 3pm, check google.com/calendar']) {
      expect(ids(t), t).toEqual([]);
    }
  });

  it('pulls links out of text, but not email addresses', () => {
    expect(linksIn('go to www.example.com/x and paypal-login.top now').map((u) => u.hostname)).toEqual(['www.example.com', 'paypal-login.top']);
    expect(linksIn('write to me@example.com')).toEqual([]);
  });
});
