import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { currencyInputStep, CURRENCY_META, type Currency } from '@/shared/kernel/domain/currency';
import {
  allocateSplitMinor,
  EXPENSE_SPLIT_KINDS,
  MAX_SPLIT_SHARES,
  type ExpenseSplit,
  type ExpenseSplitKind,
  type ExactSplitEntry,
  type ShareSplitEntry,
} from '@/shared/kernel/domain/expense-split';
import type { MemberId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, toDecimal } from '@/shared/kernel/domain/money';
import { formatAmount } from '@/shared/kernel/domain/money-format';

export interface SplitEditorMember {
  readonly id: MemberId;
  readonly name: string;
}

export interface SplitEditorValue {
  readonly kind: ExpenseSplitKind;
  readonly selectedIds: readonly MemberId[];
  readonly sharesByMember: Readonly<Record<string, string>>;
  readonly exactByMember: Readonly<Record<string, string>>;
}

export const SPLIT_KIND_LABELS: Readonly<Record<ExpenseSplitKind, string>> = {
  equal: 'Igual',
  shares: 'Por partes',
  exact: 'Por importes',
};

function minorToDecimalInput(amountMinor: number, currency: Currency): string {
  const decimals = CURRENCY_META[currency].displayDecimals;
  return toDecimal({ amountMinor, currency }).toFixed(decimals);
}

/** Construye el estado inicial del editor a partir de participantes y un `split` opcional. */
export function initialSplitEditorValue(
  selectedIds: readonly MemberId[],
  split?: ExpenseSplit,
  currency: Currency = 'EUR',
): SplitEditorValue {
  const kind: ExpenseSplitKind = split?.kind ?? 'equal';
  const sharesByMember: Record<string, string> = {};
  const exactByMember: Record<string, string> = {};

  if (split?.kind === 'shares') {
    for (const e of split.entries) sharesByMember[e.memberId] = String(e.shares);
  }
  if (split?.kind === 'exact') {
    for (const e of split.entries) {
      exactByMember[e.memberId] = minorToDecimalInput(e.amountMinor, currency);
    }
  }

  return {
    kind,
    selectedIds: [...selectedIds],
    sharesByMember,
    exactByMember,
  };
}

function parsePositiveNumber(raw: string | undefined): number | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return 0;
  const num = Number(trimmed.replace(',', '.'));
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/** Interpreta y valida el estado del editor para enviarlo a `SaveBookingItem` / `ExpenseRecorder`. */
export function resolveSplitEditorValue(
  value: SplitEditorValue,
  members: readonly SplitEditorMember[],
  totalMinor: number,
  currency: Currency,
):
  | {
      readonly ok: true;
      readonly participantIds: readonly MemberId[];
      readonly split: ExpenseSplit | undefined;
    }
  | { readonly ok: false; readonly error: string } {
  const memberOrder = members.map((m) => m.id);
  if (value.kind === 'equal') {
    const ids = memberOrder.filter((id) => value.selectedIds.includes(id));
    if (ids.length === 0) {
      return { ok: false, error: 'Selecciona al menos un integrante para repartir el gasto.' };
    }
    return { ok: true, participantIds: ids, split: undefined };
  }

  if (value.kind === 'shares') {
    const entries: ShareSplitEntry[] = [];
    for (const m of members) {
      const num = parsePositiveNumber(value.sharesByMember[m.id]);
      if (num === null) {
        return { ok: false, error: `Revisa las partes indicadas para ${m.name}.` };
      }
      if (num === 0) continue;
      if (num > MAX_SPLIT_SHARES || Math.round(num * 100) < 1) {
        return { ok: false, error: 'Cada parte debe ser mayor que 0 (máximo 1000).' };
      }
      entries.push({ memberId: m.id, shares: Math.round(num * 100) / 100 });
    }
    if (entries.length === 0) {
      return { ok: false, error: 'Indica al menos una parte mayor que 0.' };
    }
    return {
      ok: true,
      participantIds: entries.map((e) => e.memberId),
      split: { kind: 'shares', entries },
    };
  }

  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) {
    return {
      ok: false,
      error: 'El importe total debe ser mayor que 0 para repartir por importes.',
    };
  }
  const entries: ExactSplitEntry[] = [];
  let sum = 0;
  for (const m of members) {
    const raw = (value.exactByMember[m.id] ?? '').trim();
    if (!raw) continue;
    const num = Number(raw.replace(',', '.'));
    const money = Number.isFinite(num) ? moneyFromDecimal(num, currency) : null;
    if (!money || !money.ok || num < 0) {
      return { ok: false, error: `Revisa el importe indicado para ${m.name}.` };
    }
    if (money.value.amountMinor === 0) continue;
    entries.push({ memberId: m.id, amountMinor: money.value.amountMinor });
    sum += money.value.amountMinor;
  }
  if (entries.length === 0) {
    return { ok: false, error: 'Indica al menos un importe mayor que 0.' };
  }
  if (sum !== totalMinor) {
    return {
      ok: false,
      error: 'La suma de los importes del reparto debe coincidir con el total del gasto.',
    };
  }
  return {
    ok: true,
    participantIds: entries.map((e) => e.memberId),
    split: { kind: 'exact', entries },
  };
}

/**
 * Selector compartido de reparto (`Igual`, `Por partes`, `Por importes`) para Balance y Reservas.
 */
@Component({
  selector: 'tr-expense-split-editor',
  imports: [ZardButtonComponent, ZardInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './expense-split-editor.component.html',
})
export class ExpenseSplitEditorComponent {
  readonly value = model.required<SplitEditorValue>();
  readonly members = input.required<readonly SplitEditorMember[]>();
  readonly totalMinor = input<number>(0);
  readonly currency = input<Currency>('EUR');
  readonly legend = input('Entre quiénes se reparte');
  readonly emptyMessage = input('Añade integrantes al viaje para repartir este gasto.');
  readonly idPrefix = input('split');

  protected readonly kinds = EXPENSE_SPLIT_KINDS;
  protected readonly kindLabels = SPLIT_KIND_LABELS;

  protected readonly perPersonEqualHint = computed(() => {
    const val = this.value();
    const total = this.totalMinor();
    const count = val.selectedIds.length;
    if (val.kind !== 'equal' || total <= 0 || count === 0) return '';
    const share = Math.round(total / count);
    return `≈ ${formatAmount({ amountMinor: share, currency: this.currency() })} / persona (${count})`;
  });

  protected readonly sharesTotal = computed(() => {
    const map = this.value().sharesByMember;
    let total = 0;
    for (const m of this.members()) {
      const n = parsePositiveNumber(map[m.id]);
      if (n !== null && n > 0) total += n;
    }
    return Math.round(total * 100) / 100;
  });

  protected readonly currencyStep = computed(() => currencyInputStep(this.currency()));

  protected readonly sharePreviewByMember = computed<Readonly<Record<string, string>>>(() => {
    const total = this.totalMinor();
    if (total <= 0) return {};
    const val = this.value();
    const entries: ShareSplitEntry[] = [];
    for (const m of this.members()) {
      const n = parsePositiveNumber(val.sharesByMember[m.id]);
      if (n && n > 0) entries.push({ memberId: m.id, shares: n });
    }
    if (entries.length === 0) return {};
    const alloc = allocateSplitMinor(
      total,
      entries.map((e) => e.memberId),
      { kind: 'shares', entries },
    );
    const out: Record<string, string> = {};
    for (const [id, minor] of alloc) {
      out[id] = formatAmount({ amountMinor: minor, currency: this.currency() });
    }
    return out;
  });

  protected readonly exactSummary = computed(() => {
    const total = this.totalMinor();
    const cur = this.currency();
    const map = this.value().exactByMember;
    let allocated = 0;
    for (const m of this.members()) {
      const raw = (map[m.id] ?? '').trim();
      if (!raw) continue;
      const num = Number(raw.replace(',', '.'));
      if (!Number.isFinite(num) || num <= 0) continue;
      const money = moneyFromDecimal(num, cur);
      if (money.ok) allocated += money.value.amountMinor;
    }
    if (total <= 0) {
      return {
        tone: 'muted' as const,
        text: 'Introduce un importe total mayor que 0 para cuadrar.',
      };
    }
    const diff = total - allocated;
    if (diff === 0) return { tone: 'match' as const, text: 'Cuadra exacto' };
    if (diff > 0) {
      return {
        tone: 'under' as const,
        text: `Faltan ${formatAmount({ amountMinor: diff, currency: cur })}`,
      };
    }
    return {
      tone: 'over' as const,
      text: `Sobran ${formatAmount({ amountMinor: -diff, currency: cur })}`,
    };
  });

  protected setKind(nextKind: ExpenseSplitKind): void {
    const cur = this.value();
    if (cur.kind === nextKind) return;
    const members = this.members();
    const selectedSet = new Set(this.activeIdsFrom(cur, members));
    const sharesByMember: Record<string, string> = { ...cur.sharesByMember };
    const exactByMember: Record<string, string> = { ...cur.exactByMember };

    if (nextKind === 'shares') {
      for (const m of members) {
        if (cur.kind === 'equal' || !sharesByMember[m.id]) {
          sharesByMember[m.id] = selectedSet.has(m.id) ? '1' : '0';
        }
      }
    } else if (nextKind === 'exact' && this.totalMinor() > 0) {
      const alloc = this.currentAllocation(cur, members);
      for (const m of members) {
        const minor = alloc.get(m.id) ?? 0;
        exactByMember[m.id] = minor > 0 ? minorToDecimalInput(minor, this.currency()) : '';
      }
    }

    this.value.set({
      kind: nextKind,
      selectedIds: members.map((m) => m.id).filter((id) => selectedSet.has(id)),
      sharesByMember,
      exactByMember,
    });
  }

  protected toggleParticipant(id: MemberId, checked: boolean): void {
    const cur = this.value();
    const without = cur.selectedIds.filter((p) => p !== id);
    this.value.set({ ...cur, selectedIds: checked ? [...without, id] : without });
  }

  protected selectAllEqual(): void {
    const cur = this.value();
    this.value.set({ ...cur, selectedIds: this.members().map((m) => m.id) });
  }

  protected setShare(id: MemberId, raw: string): void {
    const cur = this.value();
    const n = parsePositiveNumber(raw);
    const nextMap = { ...cur.sharesByMember, [id]: raw };
    const selectedIds = this.members()
      .map((m) => m.id)
      .filter((mid) => {
        const val = parsePositiveNumber(nextMap[mid]);
        return val !== null && val > 0;
      });
    this.value.set({
      ...cur,
      sharesByMember: nextMap,
      selectedIds: n === null ? cur.selectedIds : selectedIds,
    });
  }

  protected resetAllSharesOne(): void {
    const cur = this.value();
    const sharesByMember: Record<string, string> = {};
    for (const m of this.members()) sharesByMember[m.id] = '1';
    this.value.set({
      ...cur,
      sharesByMember,
      selectedIds: this.members().map((m) => m.id),
    });
  }

  protected setExact(id: MemberId, raw: string): void {
    const cur = this.value();
    const nextMap = { ...cur.exactByMember, [id]: raw };
    const selectedIds = this.members()
      .map((m) => m.id)
      .filter((mid) => {
        const val = parsePositiveNumber(nextMap[mid]);
        return val !== null && val > 0;
      });
    this.value.set({ ...cur, exactByMember: nextMap, selectedIds });
  }

  protected fillExactEqually(): void {
    const cur = this.value();
    const total = this.totalMinor();
    if (total <= 0) return;
    const ids = this.activeIdsFrom(cur, this.members());
    const target = ids.length ? ids : this.members().map((m) => m.id);
    const alloc = allocateSplitMinor(total, target);
    const exactByMember: Record<string, string> = {};
    for (const m of this.members()) {
      const minor = alloc.get(m.id) ?? 0;
      exactByMember[m.id] = minor > 0 ? minorToDecimalInput(minor, this.currency()) : '';
    }
    this.value.set({ ...cur, exactByMember, selectedIds: target });
  }

  private activeIdsFrom(cur: SplitEditorValue, members: readonly SplitEditorMember[]): MemberId[] {
    if (cur.kind === 'equal') {
      return members.map((m) => m.id).filter((id) => cur.selectedIds.includes(id));
    }
    if (cur.kind === 'shares') {
      const ids = members
        .map((m) => m.id)
        .filter((id) => (parsePositiveNumber(cur.sharesByMember[id]) ?? 0) > 0);
      return ids.length
        ? ids
        : members.map((m) => m.id).filter((id) => cur.selectedIds.includes(id));
    }
    const ids = members
      .map((m) => m.id)
      .filter((id) => (parsePositiveNumber(cur.exactByMember[id]) ?? 0) > 0);
    return ids.length ? ids : members.map((m) => m.id).filter((id) => cur.selectedIds.includes(id));
  }

  private currentAllocation(
    cur: SplitEditorValue,
    members: readonly SplitEditorMember[],
  ): ReadonlyMap<MemberId, number> {
    const total = this.totalMinor();
    if (cur.kind === 'shares') {
      const entries: ShareSplitEntry[] = [];
      for (const m of members) {
        const n = parsePositiveNumber(cur.sharesByMember[m.id]);
        if (n && n > 0) entries.push({ memberId: m.id, shares: n });
      }
      if (entries.length) {
        return allocateSplitMinor(
          total,
          entries.map((e) => e.memberId),
          { kind: 'shares', entries },
        );
      }
    }
    const ids = members.map((m) => m.id).filter((id) => cur.selectedIds.includes(id));
    return allocateSplitMinor(total, ids);
  }
}
