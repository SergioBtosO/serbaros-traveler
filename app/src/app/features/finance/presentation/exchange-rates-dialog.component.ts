import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import {
  CURRENCY_META,
  NON_BASE_CURRENCIES,
  type Currency,
  type NonBaseCurrency,
} from '@/shared/kernel/domain/currency';
import { LEGACY_2026_11, type ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import { formatRateDecimal, rateBetween } from '../domain/exchange';
import { BalanceStore } from './balance.store';

function isCustomRate(table: ExchangeRateTable, currency: NonBaseCurrency): boolean {
  const current = table.rates[currency];
  const ref = LEGACY_2026_11.rates[currency];
  return current.numerator * ref.denominator !== ref.numerator * current.denominator;
}

/**
 * Modal de tasas propias del viaje (D-48, ADR-024). Muestra USD, COP, las monedas usadas en el
 * viaje y las ya personalizadas; el resto de monedas admitidas queda accesible bajo demanda sin
 * recargar lo ya registrado.
 */
@Component({
  selector: 'tr-exchange-rates-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent, ZardInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './exchange-rates-dialog.component.html',
})
export class ExchangeRatesDialogComponent {
  protected readonly store = inject(BalanceStore);

  readonly visible = model(false);
  readonly table = input.required<ExchangeRateTable>();
  readonly usedCurrencies = input<readonly Currency[]>([]);

  protected readonly currencyMeta = CURRENCY_META;
  protected readonly values = signal<Partial<Record<NonBaseCurrency, string>>>({});
  private readonly initialValues = signal<Partial<Record<NonBaseCurrency, string>>>({});
  /** Versión de la tabla que enseña el formulario; `null`, cerrado. */
  private shown: string | null = null;
  protected readonly showMore = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly isCustom = computed(() => this.table().version !== 'legacy-2026-11');

  protected readonly primaryCurrencies = computed<readonly NonBaseCurrency[]>(() => {
    const used = new Set<Currency>(this.usedCurrencies());
    const t = this.table();
    return NON_BASE_CURRENCIES.filter(
      (c) => c === 'USD' || c === 'COP' || used.has(c) || isCustomRate(t, c),
    );
  });

  protected readonly otherCurrencies = computed<readonly NonBaseCurrency[]>(() => {
    const primary = new Set<NonBaseCurrency>(this.primaryCurrencies());
    return NON_BASE_CURRENCIES.filter((c) => !primary.has(c));
  });

  constructor() {
    effect(() => {
      if (!this.visible()) {
        this.shown = null;
        return;
      }
      const t = this.table();
      // Abierto, solo se vuelve a rellenar si alguien cambió las tasas: con las antiguas, guardar otra vez
      // desharía su cambio sin que nadie lo viera. El aviso se queda.
      if (t.version === this.shown) return;
      const opening = this.shown === null;
      this.shown = t.version;
      untracked(() => {
        const next: Partial<Record<NonBaseCurrency, string>> = {};
        for (const c of NON_BASE_CURRENCIES) {
          next[c] = formatRateDecimal(rateBetween(t, 'EUR', c).rate);
        }
        this.values.set(next);
        this.initialValues.set(next);
        if (!opening) return;
        this.showMore.set(false);
        this.formError.set(null);
      });
    });
  }

  protected setRate(currency: NonBaseCurrency, value: string): void {
    this.values.update((prev) => ({ ...prev, [currency]: value }));
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const current = this.values();
    const initial = this.initialValues();
    const payload: Partial<Record<NonBaseCurrency, string>> = {};
    for (const c of this.primaryCurrencies()) {
      payload[c] = current[c] ?? '';
    }
    for (const c of this.otherCurrencies()) {
      const nextVal = current[c] ?? '';
      if (nextVal.trim() !== (initial[c] ?? '').trim()) {
        payload[c] = nextVal;
      }
    }
    const err = await this.store.setExchangeRates(payload, this.shown ?? this.table().version);
    if (err) {
      this.formError.set(err);
      return;
    }
    this.visible.set(false);
  }

  protected async reset(): Promise<void> {
    const err = await this.store.resetExchangeRates();
    if (err) {
      this.formError.set(err);
      return;
    }
    this.visible.set(false);
  }
}
