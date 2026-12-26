import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import { RECEIPT_ACCEPT, RECEIPT_MAX_BYTES } from '@/shared/kernel/application/receipt-validation';
import { CURRENCIES, currencyInputStep, type Currency } from '@/shared/kernel/domain/currency';
import type { MemberId, StopId } from '@/shared/kernel/domain/ids';
import { moneyFromDecimal, toDecimal } from '@/shared/kernel/domain/money';
import { parseLocalDate } from '@/shared/kernel/domain/time';
import {
  ExpenseSplitEditorComponent,
  initialSplitEditorValue,
  resolveSplitEditorValue,
  type SplitEditorValue,
} from '@/shared/ui/expense-split-editor.component';
import {
  MANUAL_DEFAULT_STATUS,
  type BookingItem,
  type BookingItemInput,
  type BookingPayer,
  NO_PAYER,
} from '../domain/booking-item';
import {
  BOOKING_CATEGORIES,
  BOOKING_STATUSES,
  type BookingCategory,
  type BookingDirection,
  type BookingSourceKey,
  type BookingStatus,
} from '../domain/booking-vocabulary';
import { CATEGORY_LABELS, FORM_HEADINGS, STATUS_LABELS } from './booking-labels';
import { BookingsStore } from './bookings.store';

/** Alta pre-rellenada (pestaña, «Por destino»). */
export interface BookingDraft {
  readonly category: BookingCategory;
  readonly title?: string;
  readonly location?: string;
  readonly sourceKey?: BookingSourceKey;
  readonly routeStopRef?: StopId;
}

interface FormValue {
  category: BookingCategory;
  direction: BookingDirection;
  status: BookingStatus;
  title: string;
  location: string;
  code: string;
  startDate: string;
  endDate: string;
  cost: string;
  currency: Currency;
  payer: string;
  split: SplitEditorValue;
  url: string;
  notes: string;
  receiptFile: File | null;
  receiptName: string;
  existingReceiptName: string;
  removeReceipt: boolean;
}

const FUND = '__fund__';

/**
 * Alta y edición de una partida (legacy M `#booking-form`, l. 4452-4580 y 11187-11297). Las altas
 * nacen «reservado» (RN-43). El enlace se valida como `SafeUrl` (ADR-016) y el resto de reglas, en el
 * dominio. El reparto queda automático si coincide con el que resolvería la ruta; si no, manual.
 */
@Component({
  selector: 'tr-booking-item-dialog',
  imports: [
    ...ZardDialogImports,
    ExpenseSplitEditorComponent,
    ZardButtonComponent,
    ZardInputComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './booking-item-dialog.component.html',
})
export class BookingItemDialogComponent {
  protected readonly store = inject(BookingsStore);
  readonly visible = model(false);
  readonly item = input<BookingItem | null>(null);
  readonly draft = input<BookingDraft>({ category: 'lodging' });
  readonly saved = output<BookingCategory>();

  protected readonly categories = BOOKING_CATEGORIES.map((value) => ({
    value,
    label: CATEGORY_LABELS[value],
  }));
  protected readonly statuses = BOOKING_STATUSES.map((value) => ({
    value,
    label: value === 'paid' ? 'Pagado / Confirmado' : STATUS_LABELS[value],
  }));
  protected readonly currencies = CURRENCIES;
  protected readonly currencyInputStep = currencyInputStep;
  protected readonly fund = FUND;
  protected readonly receiptAccept = RECEIPT_ACCEPT;
  /** La partida que enseña el formulario. Tras un conflicto es la recargada, no la que se abrió. */
  private readonly editing = signal<BookingItem | null>(null);
  protected readonly form = signal<FormValue>(this.blank());
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly parsedTotalMinor = computed(() => {
    const f = this.form();
    const parsed = f.cost.trim() === '' ? 0 : Number(f.cost.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    const cost = moneyFromDecimal(parsed, f.currency);
    return cost.ok && cost.value.amountMinor > 0 ? cost.value.amountMinor : 0;
  });

  protected readonly heading = computed(() => {
    const title = FORM_HEADINGS[this.form().category];
    return this.editing() ? `Editar · ${title}` : title;
  });
  /** Integrantes elegibles: los activos y, al editar, los que ya estaban (historial, D-16). */
  protected readonly people = computed(() => {
    const current = new Set<string>(
      this.editing() ? this.store.participantsOf(this.editing()!) : [],
    );
    return this.store.members().filter((m) => m.status !== 'inactive' || current.has(m.id));
  });
  protected readonly payers = computed(() => {
    const item = this.editing();
    const current = item?.payer.kind === 'member' ? item.payer.memberId : null;
    return this.store.members().filter((m) => m.status !== 'inactive' || m.id === current);
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const item = this.item();
      const draft = this.draft();
      untracked(() => {
        this.error.set(null);
        this.editing.set(item);
        this.form.set(item ? this.fromItem(item) : this.blank(draft));
      });
    });
  }

  protected patch(value: Partial<FormValue>): void {
    this.form.update((f) => ({ ...f, ...value }));
  }

  protected onReceiptSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0] ?? null;
    if (!file) return;
    if (file.size > RECEIPT_MAX_BYTES) {
      this.error.set('El recibo pesa más de 5 MB. Elige uno más ligero.');
      inputEl.value = '';
      return;
    }
    this.error.set(null);
    this.patch({ receiptFile: file, receiptName: file.name, removeReceipt: false });
  }

  protected clearReceipt(inputEl?: HTMLInputElement): void {
    const hadExisting = Boolean(this.editing()?.receipt);
    this.patch({
      receiptFile: null,
      receiptName: '',
      existingReceiptName: '',
      removeReceipt: hadExisting,
    });
    if (inputEl) inputEl.value = '';
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const input = this.toInput();
    if (typeof input === 'string') {
      this.error.set(input);
      return;
    }
    const f = this.form();
    this.busy.set(true);
    const error = await this.store.save(this.editing(), input, {
      ...(f.receiptFile ? { receipt: { file: f.receiptFile, name: f.receiptName } } : {}),
      ...(f.removeReceipt && !f.receiptFile ? { removeReceipt: true } : {}),
    });
    this.busy.set(false);
    if (error) {
      this.showLatest();
      this.error.set(error);
      return;
    }
    this.visible.set(false);
    this.saved.emit(input.category);
  }

  /**
   * Si alguien cambió la partida, el formulario pasa a enseñar la de ahora. Con los valores antiguos, un
   * segundo «Guardar» desharía el cambio de la otra persona sin que nadie lo viera.
   */
  private showLatest(): void {
    const shown = this.editing();
    const latest = shown && this.store.items().find((i) => i.id === shown.id);
    if (!latest || latest.meta.version === shown.meta.version) return;
    this.editing.set(latest);
    this.form.set(this.fromItem(latest));
  }

  private blank(draft: BookingDraft = { category: 'lodging' }): FormValue {
    const first = this.store.assignable()[0];
    const currency = this.store.currency() ?? 'EUR';
    return {
      category: draft.category,
      direction: 'expense',
      status: MANUAL_DEFAULT_STATUS,
      title: draft.title ?? '',
      location: draft.location ?? '',
      code: '',
      startDate: '',
      endDate: '',
      cost: '',
      currency,
      payer: first?.id ?? '',
      split: initialSplitEditorValue(
        this.store.assignable().map((m) => m.id) ?? [],
        undefined,
        currency,
      ),
      url: '',
      notes: '',
      receiptFile: null,
      receiptName: '',
      existingReceiptName: '',
      removeReceipt: false,
    };
  }

  private fromItem(item: BookingItem): FormValue {
    return {
      category: item.category,
      direction: item.direction ?? 'expense',
      status: item.status,
      title: item.title,
      location: item.location,
      code: item.code,
      startDate: item.startDate ?? '',
      endDate: item.endDate ?? '',
      cost: String(toDecimal(item.cost)),
      currency: item.cost.currency,
      payer:
        item.payer.kind === 'member' ? item.payer.memberId : item.payer.kind === 'fund' ? FUND : '',
      split: initialSplitEditorValue(
        [...this.store.participantsOf(item)] as MemberId[],
        item.split,
        item.cost.currency,
      ),
      url: item.url ?? '',
      notes: item.notes,
      receiptFile: null,
      receiptName: '',
      existingReceiptName: item.receipt ? item.receiptName || 'comprobante' : '',
      removeReceipt: false,
    };
  }

  /** Del formulario al comando; un texto si algo no se puede interpretar. */
  private toInput(): BookingItemInput | string {
    const f = this.form();
    const amount = f.cost.trim() === '' ? 0 : Number(f.cost.replace(',', '.'));
    const cost = moneyFromDecimal(amount, f.currency);
    if (!cost.ok || Number.isNaN(amount))
      return 'Escribe el coste como un número (por ejemplo, 120,50).';
    const startDate = f.startDate ? parseLocalDate(f.startDate) : null;
    const endDate = f.endDate ? parseLocalDate(f.endDate) : null;
    if ((f.startDate && !startDate) || (f.endDate && !endDate)) return 'Revisa las fechas.';
    const payer: BookingPayer =
      f.payer === FUND
        ? { kind: 'fund' }
        : f.payer
          ? { kind: 'member', memberId: f.payer as MemberId }
          : { kind: 'none' };
    const resolvedSplit =
      f.split.kind === 'equal'
        ? { ok: true as const, participantIds: f.split.selectedIds, split: undefined }
        : resolveSplitEditorValue(f.split, this.people(), cost.value.amountMinor, f.currency);
    if (!resolvedSplit.ok) return resolvedSplit.error;
    const draft = this.editing() ? null : this.draft();
    const base = this.editing() ?? {
      sourceKey: draft?.sourceKey ?? null,
      routeStopRef: draft?.routeStopRef ?? null,
      // Un alta aún no es gasto real: el reparto automático sigue la regla de lo previsto.
      status: 'pending' as const,
      payer: NO_PAYER,
      participants: { mode: 'auto' as const, ids: [] },
    };
    let mode: 'auto' | 'manual' = 'manual';
    if (!resolvedSplit.split) {
      // El automático con los guardados de la partida: si la parada ya no está, caen en «guardados» y
      // editar solo el título no convierte el reparto en manual (D-45, revisión QA).
      const auto = this.store.participantsOf({
        ...(base as BookingItem),
        participants: { mode: 'auto', ids: base.participants.ids },
      });
      const same =
        auto.length === resolvedSplit.participantIds.length &&
        auto.every((id) => resolvedSplit.participantIds.includes(id as MemberId));
      mode = same ? 'auto' : 'manual';
    }
    return {
      category: f.category,
      ...(f.direction === 'income' ? { direction: 'income' as const } : {}),
      status: f.status,
      title: f.title,
      cost: cost.value,
      payer,
      participants: { mode, ids: [...resolvedSplit.participantIds] },
      ...(resolvedSplit.split ? { split: resolvedSplit.split } : {}),
      startDate,
      endDate,
      location: f.location,
      code: f.code,
      url: f.url,
      notes: f.notes,
      ...(draft
        ? { sourceKey: draft.sourceKey ?? null, routeStopRef: draft.routeStopRef ?? null }
        : {}),
    };
  }
}
