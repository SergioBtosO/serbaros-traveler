import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { normalizeForComparison } from '@/shared/kernel/domain/text';
import type { CountryKey, PaintedCountries, PaintedCountry } from '../../domain/painted-country';
import { CATEGORY_LABELS } from '../country-categories';
import type { MapCountry } from '../map/map-view-model';
import type { PlannerCountry } from '../planner.store';

type CountryTab = 'all' | 'painted';

/**
 * Países del mundo con buscador (TV1-027, legacy `#country-list` con las pestañas «Todos» y
 * «Seleccionados», l. 2497). Pintar desde aquí hace lo mismo que tocar el país en el mapa, y es la vía
 * accesible con teclado y lector de pantalla.
 */
@Component({
  selector: 'tr-country-list',
  imports: [ZardButtonComponent, ZardInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './country-list.component.html',
})
export class CountryListComponent {
  readonly countries = input.required<readonly PlannerCountry[]>();
  readonly painted = input.required<PaintedCountries>();
  readonly paintedCount = input.required<number>();
  readonly total = input.required<number>();
  readonly percent = input.required<number>();
  readonly countryToggled = output<MapCountry>();

  protected readonly categoryLabels = CATEGORY_LABELS;
  protected readonly tab = signal<CountryTab>('all');
  protected readonly query = signal('');

  protected readonly visible = computed(() => {
    const query = normalizeForComparison(this.query());
    return this.countries().filter(
      (c) =>
        (this.tab() === 'all' || this.paintedOf(c.key) !== undefined) &&
        (!query || c.search.includes(query)),
    );
  });

  protected paintedOf(key: string): PaintedCountry | undefined {
    const painted = this.painted();
    return Object.hasOwn(painted, key) ? painted[key as CountryKey] : undefined;
  }

  protected toggle(country: PlannerCountry): void {
    this.countryToggled.emit({ key: country.key, nameEn: country.nameEn });
  }
}
