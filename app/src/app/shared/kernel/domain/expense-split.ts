import { domainError, type DomainError } from './domain-error';
import type { MemberId } from './ids';
import { err, ok, type Result } from './result';

/** Modos de reparto de un gasto entre participantes (C3, Paso 2 de Balance). */
export const EXPENSE_SPLIT_KINDS = ['equal', 'shares', 'exact'] as const;
export type ExpenseSplitKind = (typeof EXPENSE_SPLIT_KINDS)[number];

export const MAX_SPLIT_SHARES = 1000;

export interface ShareSplitEntry {
  readonly memberId: MemberId;
  /** Partes o pesos positivos (> 0, hasta 2 decimales). */
  readonly shares: number;
}

export interface ExactSplitEntry {
  readonly memberId: MemberId;
  /** Importe positivo en unidades menores de la moneda del gasto. */
  readonly amountMinor: number;
}

export type ExpenseSplit =
  | { readonly kind: 'equal' }
  | { readonly kind: 'shares'; readonly entries: readonly ShareSplitEntry[] }
  | { readonly kind: 'exact'; readonly entries: readonly ExactSplitEntry[] };

function sameMemberSet(
  entries: readonly { readonly memberId: MemberId }[],
  participantIds: readonly MemberId[],
): boolean {
  const expected = new Set(participantIds);
  if (entries.length !== expected.size || participantIds.length !== expected.size) return false;
  const seen = new Set<MemberId>();
  for (const e of entries) {
    if (!expected.has(e.memberId) || seen.has(e.memberId)) return false;
    seen.add(e.memberId);
  }
  return seen.size === expected.size;
}

/** Valida que `split` sea coherente con el importe total y el conjunto de `participantIds`. */
export function validateExpenseSplit(
  split: ExpenseSplit | undefined,
  totalMinor: number,
  participantIds: readonly MemberId[],
): Result<ExpenseSplit | undefined, DomainError> {
  if (!split || split.kind === 'equal') return ok(split);
  if (participantIds.length === 0 || !sameMemberSet(split.entries, participantIds)) {
    return err(
      domainError(
        'BOOKING_SPLIT_INVALID',
        'El reparto desigual debe coincidir exactamente con los participantes seleccionados',
      ),
    );
  }
  if (split.kind === 'shares') {
    for (const e of split.entries) {
      if (
        typeof e.shares !== 'number' ||
        !Number.isFinite(e.shares) ||
        e.shares <= 0 ||
        e.shares > MAX_SPLIT_SHARES ||
        Math.round(e.shares * 100) < 1
      ) {
        return err(
          domainError(
            'BOOKING_SPLIT_SHARES_INVALID',
            `Cada parte debe ser mayor que 0 y como máximo ${MAX_SPLIT_SHARES}`,
          ),
        );
      }
    }
    return ok({
      kind: 'shares',
      entries: split.entries.map((e) => ({
        memberId: e.memberId,
        shares: Math.round(e.shares * 100) / 100,
      })),
    });
  }
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) {
    return err(
      domainError(
        'BOOKING_SPLIT_EXACT_INVALID',
        'El importe total debe ser mayor que 0 para repartir por importes exactos',
      ),
    );
  }
  let sum = 0;
  for (const e of split.entries) {
    if (!Number.isSafeInteger(e.amountMinor) || e.amountMinor <= 0) {
      return err(
        domainError('BOOKING_SPLIT_EXACT_INVALID', 'Cada importe del reparto debe ser mayor que 0'),
      );
    }
    sum += e.amountMinor;
  }
  if (sum !== totalMinor) {
    return err(
      domainError(
        'BOOKING_SPLIT_SUM_MISMATCH',
        'La suma de los importes del reparto debe coincidir con el total del gasto',
      ),
    );
  }
  return ok({
    kind: 'exact',
    entries: split.entries.map((e) => ({ memberId: e.memberId, amountMinor: e.amountMinor })),
  });
}

function splitEqualMinor(
  amountMinor: number,
  participantsInOrder: readonly MemberId[],
): ReadonlyMap<MemberId, number> {
  const n = participantsInOrder.length;
  const shares = new Map<MemberId, number>();
  if (n === 0) return shares;
  const base = Math.floor(amountMinor / n);
  const remainder = amountMinor - base * n;
  participantsInOrder.forEach((id, index) => shares.set(id, base + (index < remainder ? 1 : 0)));
  return shares;
}

/**
 * Reparte `totalMinor` enteros entre `participantsInOrder` (ya en orden de alta) según `split`,
 * usando restos mayores con `BigInt` y desempatando por orden de alta (D-13, R3) para que la suma
 * sea exactamente `totalMinor`.
 */
export function allocateSplitMinor(
  totalMinor: number,
  participantsInOrder: readonly MemberId[],
  split?: ExpenseSplit,
): ReadonlyMap<MemberId, number> {
  if (participantsInOrder.length === 0) return new Map();
  if (totalMinor <= 0) return new Map(participantsInOrder.map((id) => [id, 0]));
  if (!split || split.kind === 'equal') return splitEqualMinor(totalMinor, participantsInOrder);

  const weightsById = new Map<MemberId, bigint>();
  if (split.kind === 'shares') {
    for (const e of split.entries) {
      const scaled = Math.max(0, Math.round(e.shares * 100));
      weightsById.set(e.memberId, BigInt(scaled));
    }
  } else {
    for (const e of split.entries) {
      const amt = Math.max(0, Math.round(e.amountMinor));
      weightsById.set(e.memberId, BigInt(amt));
    }
  }

  const weights = participantsInOrder.map((id) => weightsById.get(id) ?? 0n);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0n);
  if (totalWeight <= 0n) return splitEqualMinor(totalMinor, participantsInOrder);

  const totalBig = BigInt(totalMinor);
  const floors = weights.map((w) => Number((totalBig * w) / totalWeight));
  const remainders = weights.map((w) => (totalBig * w) % totalWeight);
  const left = totalMinor - floors.reduce((acc, v) => acc + v, 0);

  if (left > 0) {
    const indices = participantsInOrder
      .map((_, index) => index)
      .sort((a, b) =>
        remainders[b]! > remainders[a]! ? 1 : remainders[b]! < remainders[a]! ? -1 : a - b,
      );
    for (let i = 0; i < left; i++) {
      floors[indices[i]!]! += 1;
    }
  }

  return new Map(participantsInOrder.map((id, index) => [id, floors[index]!]));
}

export function remapExpenseSplit(
  split: ExpenseSplit | undefined,
  memberIds: ReadonlyMap<MemberId, MemberId>,
): ExpenseSplit | undefined {
  if (!split || split.kind === 'equal') return split;
  if (split.kind === 'shares') {
    return {
      kind: 'shares',
      entries: split.entries.map((e) => ({
        memberId: memberIds.get(e.memberId) ?? e.memberId,
        shares: e.shares,
      })),
    };
  }
  return {
    kind: 'exact',
    entries: split.entries.map((e) => ({
      memberId: memberIds.get(e.memberId) ?? e.memberId,
      amountMinor: e.amountMinor,
    })),
  };
}

export function expenseSplitEquals(a?: ExpenseSplit, b?: ExpenseSplit): boolean {
  const kindA = a?.kind ?? 'equal';
  const kindB = b?.kind ?? 'equal';
  if (kindA !== kindB) return false;
  if (kindA === 'equal') return true;
  if (a?.kind === 'shares' && b?.kind === 'shares') {
    if (a.entries.length !== b.entries.length) return false;
    const mapB = new Map(b.entries.map((e) => [e.memberId, Math.round(e.shares * 100)]));
    return a.entries.every((e) => mapB.get(e.memberId) === Math.round(e.shares * 100));
  }
  if (a?.kind === 'exact' && b?.kind === 'exact') {
    if (a.entries.length !== b.entries.length) return false;
    const mapB = new Map(b.entries.map((e) => [e.memberId, e.amountMinor]));
    return a.entries.every((e) => mapB.get(e.memberId) === e.amountMinor);
  }
  return false;
}
