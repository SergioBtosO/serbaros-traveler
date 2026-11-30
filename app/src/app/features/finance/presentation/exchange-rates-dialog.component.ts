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
import type { ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';
import { formatRateDecimal, rateBetween } from '../domain/exchange';
import { BalanceStore } from './balance.store';

/**
 * Modal de tasas propias del viaje (D-48). Permite fijar cuántas unidades de USD y COP equivalen
 * a 1 EUR o restablecer la tabla de referencia `legacy-2026-11` sin mover lo ya registrado.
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

  protected readonly usd = signal('');
  protected readonly cop = signal('');
  protected readonly formError = signal<string | null>(null);
  protected readonly isCustom = computed(() => this.table().version !== 'legacy-2026-11');

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        const t = this.table();
        this.usd.set(formatRateDecimal(rateBetween(t, 'EUR', 'USD').rate));
        this.cop.set(formatRateDecimal(rateBetween(t, 'EUR', 'COP').rate));
        this.formError.set(null);
      });
    });
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const err = await this.store.setExchangeRates(this.usd(), this.cop());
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
