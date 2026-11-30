import { LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant, LocalDate } from '@/shared/kernel/domain/time';
import { rateBetween } from './exchange';
import { createPayment, paymentInEur, type PaymentId, type PaymentInput } from './payment';

const AT = '2026-11-30T10:00:00.000Z' as Instant;
const A = 'a' as MemberId;
const B = 'b' as MemberId;

const input = (overrides: Partial<PaymentInput> = {}): PaymentInput => ({
  from: B,
  to: A,
  amount: { amountMinor: 3_333, currency: 'EUR' },
  type: 'full',
  date: '2026-11-30' as LocalDate,
  method: 'Bizum / Nequi',
  notes: '  Cena  ',
  ...overrides,
});

const rate = rateBetween(LEGACY_2026_11, 'EUR', 'EUR');

describe('Payment (RN-60, D-48)', () => {
  it('crea un pago con su tasa aplicada y las notas limpias', () => {
    const created = createPayment('p1' as PaymentId, 't1' as TripId, input(), rate, AT);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value).toMatchObject({
      from: B,
      to: A,
      type: 'full',
      notes: 'Cena',
      appliedRate: rate,
      receipt: null,
      meta: { createdAt: AT, version: 1 },
    });
  });

  it('LIM-02: rechaza importes de 0 o negativos', () => {
    for (const amountMinor of [0, -100]) {
      const created = createPayment(
        'p1' as PaymentId,
        't1' as TripId,
        input({ amount: { amountMinor, currency: 'EUR' } }),
        rate,
        AT,
      );
      expect(created.ok ? null : created.error.code).toBe('PAYMENT_AMOUNT_NOT_POSITIVE');
    }
  });

  it('rechaza pagarse a uno mismo, una tasa de otra moneda y un medio desconocido', () => {
    const self = createPayment('p' as PaymentId, 't' as TripId, input({ to: B }), rate, AT);
    expect(self.ok ? null : self.error.code).toBe('PAYMENT_SAME_MEMBER');
    const wrongRate = createPayment(
      'p' as PaymentId,
      't' as TripId,
      input(),
      rateBetween(LEGACY_2026_11, 'COP', 'EUR'),
      AT,
    );
    expect(wrongRate.ok ? null : wrongRate.error.code).toBe('PAYMENT_RATE_MISMATCH');
    const method = createPayment(
      'p' as PaymentId,
      't' as TripId,
      input({ method: 'Oro' }),
      rate,
      AT,
    );
    expect(method.ok ? null : method.error.code).toBe('PAYMENT_METHOD_INVALID');
    const long = createPayment(
      'p' as PaymentId,
      't' as TripId,
      input({ notes: 'x'.repeat(2001) }),
      rate,
      AT,
    );
    expect(long.ok ? null : long.error.code).toBe('PAYMENT_NOTES_TOO_LONG');
  });

  it('BAL-03: un pago en COP se convierte a EUR con la tasa guardada (D-48)', () => {
    const cop = createPayment(
      'p' as PaymentId,
      't' as TripId,
      input({ amount: { amountMinor: 29_871_600, currency: 'COP' } }),
      rateBetween(LEGACY_2026_11, 'COP', 'EUR'),
      AT,
    );
    expect(cop.ok && paymentInEur(cop.value)).toEqual({ amountMinor: 6_424, currency: 'EUR' });
  });
});
