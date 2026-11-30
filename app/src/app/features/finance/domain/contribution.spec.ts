import type { MemberId } from '@/shared/kernel/domain/ids';
import { LEGACY_2026_11, type ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import type { LocalDate } from '@/shared/kernel/domain/time';
import {
  CONTRIBUTION_METHOD_MAX,
  CONTRIBUTION_NOTES_MAX,
  createContribution,
  type ContributionId,
} from './contribution';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const base = {
  id: uuid(1) as ContributionId,
  memberId: uuid(2) as MemberId,
  amount: { amountMinor: 10000, currency: 'EUR' as const },
  date: '2026-11-30' as LocalDate,
  method: 'Transferencia',
  notes: '  Cuota   inicial ',
};

describe('Contribution', () => {
  it('crea un aporte pagado y manual por defecto, con la nota limpia y la tasa aplicada (D-48)', () => {
    const made = createContribution(base);
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.value).toMatchObject({
      status: 'paid',
      origin: 'manual',
      notes: 'Cuota inicial',
      amountEur: { amountMinor: 10000, currency: 'EUR' },
      appliedRate: { tableVersion: 'legacy-2026-11', from: 'EUR', to: 'EUR', rate: '1/1' },
      legacyId: null,
    });
  });

  it('convierte a EUR con la tabla del viaje y guarda la fracción usada', () => {
    const table: ExchangeRateTable = {
      version: 'viaje-1',
      rates: { ...LEGACY_2026_11.rates, USD: { numerator: 110n, denominator: 100n } },
    };
    const made = createContribution(
      { ...base, amount: { amountMinor: 11000, currency: 'USD' } },
      table,
    );
    if (!made.ok) throw new Error(made.error.code);
    expect(made.value.amountEur).toEqual({ amountMinor: 10000, currency: 'EUR' });
    expect(made.value.appliedRate).toEqual({
      tableVersion: 'viaje-1',
      from: 'USD',
      to: 'EUR',
      rate: '100/110',
    });
  });

  it('rechaza importes ≤ 0 (RN-61)', () => {
    for (const amountMinor of [0, -1]) {
      const made = createContribution({ ...base, amount: { amountMinor, currency: 'EUR' } });
      expect(made.ok ? null : made.error.code).toBe('CONTRIBUTION_AMOUNT_NOT_POSITIVE');
    }
  });

  it('rechaza un medio vacío o demasiado largo y una nota demasiado larga', () => {
    const empty = createContribution({ ...base, method: '  ' });
    expect(empty.ok ? null : empty.error.code).toBe('CONTRIBUTION_METHOD_EMPTY');
    const long = createContribution({ ...base, method: 'x'.repeat(CONTRIBUTION_METHOD_MAX + 1) });
    expect(long.ok ? null : long.error.code).toBe('CONTRIBUTION_METHOD_TOO_LONG');
    const notes = createContribution({ ...base, notes: 'x'.repeat(CONTRIBUTION_NOTES_MAX + 1) });
    expect(notes.ok ? null : notes.error.code).toBe('CONTRIBUTION_NOTES_TOO_LONG');
  });
});
