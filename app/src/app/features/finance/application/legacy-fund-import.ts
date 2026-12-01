import { parseCurrency } from '@/shared/kernel/domain/currency';
import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import { convertMoney, LEGACY_2026_11 } from '@/shared/kernel/domain/exchange-rates';
import { isUuid } from '@/shared/kernel/domain/id';
import type { MemberId, TripId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal } from '@/shared/kernel/domain/money';
import { parseLocalDate, type Instant, type LocalDate } from '@/shared/kernel/domain/time';
import type { CommonFund, LegacyFundOrphans } from '../domain/common-fund';
import {
  CONTRIBUTION_METHOD_MAX,
  CONTRIBUTION_NOTES_MAX,
  createContribution,
  type Contribution,
  type ContributionId,
} from '../domain/contribution';
import type { LegacyFinancePayload } from './legacy-finance-payload-reader';

export const LEGACY_FUND_SOURCE = 'localStorage#finance-fund-v1' as const;

/** FNV-1a de 32 bits (determinista, sin IO). No es criptográfico: solo traza e ids estables. */
function fnv1a(text: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

const hex = (n: number) => n.toString(16).padStart(8, '0');

/** Huella del fondo consumido (traza del `MigrationRecord` propio, ADR-005). */
const checksumOf = (text: string): string =>
  `fnv1a64:${hex(fnv1a(text, 0x811c9dc5))}${hex(fnv1a(text, 0x01000193))}`;

/**
 * Id V1 de un aporte legacy: UUID v8 derivado de `tripId` y del id legacy. Es el mismo cada vez que se
 * lee el payload, antes y después de consumirlo, así que borrar un aporte aún sin consumir funciona.
 */
export function legacyContributionId(tripId: TripId, legacyId: string): ContributionId {
  const seed = `fund:${tripId}:${legacyId}`;
  const raw = [0x811c9dc5, 0x5bd1e995, 0x27d4eb2f, 0x165667b1]
    .map((s) => hex(fnv1a(seed, s)))
    .join('');
  const variant = ((parseInt(raw[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-8${raw.slice(13, 16)}-${variant}${raw.slice(17, 20)}-${raw.slice(20, 32)}` as ContributionId;
}

export interface LegacyFundImport {
  readonly fund: CommonFund;
  /** D-55: aportes de personas que ya no están en el viaje (también en `fund.legacyImport.orphans`). */
  readonly orphans: LegacyFundOrphans;
}

/**
 * Convierte el fondo legacy (`booking.fund`, B1) en un `CommonFund`, sin escribir nada. Los aportes
 * legacy no tienen estado: son `paid` (D-51). Moneda desconocida → EUR, como el legacy (L10214). Importes half-even a céntimos (ADR-018) y convertidos con `legacy-2026-11`, la tabla
 * con que se entiende todo lo registrado antes de S06 (D-48). Fecha ilegible → `fallbackDate`.
 *
 * **D-55**: un aporte de una persona que ya no está en el `idMap` (el legacy lo pinta como
 * «Integrante» y lo suma) no se importa: no hay a quién imputarlo. Se cuentan su número y su importe
 * en EUR (`orphans`, también en la traza) para que P27 avise. Un importe ilegible o ≤ 0 (el legacy no
 * lo permitía) se ignora. El payload no se toca (sigue en `legacyPayloads`), así que no se pierde.
 */
export function importLegacyFund(
  payload: LegacyFinancePayload,
  at: Instant,
  fallbackDate: LocalDate,
): LegacyFundImport {
  const { tripId } = payload;
  const legacyToNew = new Map(Object.entries(payload.idMap).map(([id, legacy]) => [legacy, id]));
  const seen = new Set<string>();
  const contributions: Contribution[] = [];
  let orphanCount = 0;
  let orphanMinor = 0;
  payload.fund.contributions.forEach((raw, index) => {
    let key = raw.id || `fc_${index}`;
    while (seen.has(key)) key = `${key}#${index}`;
    seen.add(key);
    const memberId = Object.hasOwn(payload.idMap, raw.memberId)
      ? raw.memberId
      : legacyToNew.get(raw.memberId);
    const currency = parseCurrency(raw.currency ?? '') ?? 'EUR';
    const amount = moneyFromDecimal(Number(raw.amount) || 0, currency);
    if (!amount.ok || amount.value.amountMinor <= 0) return;
    if (!memberId || !isUuid(memberId)) {
      orphanCount++;
      orphanMinor += convertMoney(amount.value, 'EUR', LEGACY_2026_11).amountMinor;
      return;
    }
    const made = createContribution(
      {
        id: legacyContributionId(tripId, key),
        memberId: memberId as MemberId,
        amount: amount.value,
        date: parseLocalDate(raw.date ?? '') ?? fallbackDate,
        method: (raw.method || '').trim().slice(0, CONTRIBUTION_METHOD_MAX) || 'Transferencia',
        notes: (raw.notes ?? '').trim().slice(0, CONTRIBUTION_NOTES_MAX),
        status: 'paid',
        origin: 'manual',
        legacyId: raw.id || null,
      },
      LEGACY_2026_11,
    );
    if (made.ok) contributions.push(made.value);
  });
  const checksum = checksumOf(JSON.stringify(payload.fund));
  const orphans: LegacyFundOrphans = {
    count: orphanCount,
    amountEur: { amountMinor: orphanMinor, currency: 'EUR' },
  };
  return {
    fund: {
      tripId,
      closed: payload.fund.closed === true,
      contributions,
      legacyImport: {
        sourceKey: LEGACY_FUND_SOURCE,
        checksum,
        contributions: contributions.length,
        at,
        orphans,
      },
      meta: newMetadata(at),
    },
    orphans,
  };
}
