import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSearch, lucideX } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';

export interface CitySearchResult {
  readonly name: string;
  readonly countryNameEs: string;
  readonly point: { readonly lat: number; readonly lon: number };
  readonly badge?: string;
  readonly actionLabel?: string;
}

export interface CitySearchState {
  readonly scope: 'popular' | 'world';
  readonly status: 'idle' | 'loading' | 'done' | 'degraded' | 'error';
  readonly results: readonly CitySearchResult[];
}

export const IDLE_CITY_SEARCH: CitySearchState = {
  scope: 'popular',
  status: 'idle',
  results: [],
};

/**
 * Combobox flotante para buscar ciudades (lista local al escribir + OpenStreetMap al pulsar «Buscar»).
 * Reutilizado en el Planificador (paradas) y en Integrantes (Vive en, Sale desde, Regresa a).
 */
@Component({
  selector: 'tr-city-combobox',
  imports: [NgIcon, ZardButtonComponent, ZardInputComponent],
  viewProviders: [provideIcons({ lucideSearch, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'relative block',
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
  },
  templateUrl: './city-combobox.component.html',
})
export class CityComboboxComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly inputId = input('city-search');
  readonly label = input('Buscar ciudad');
  readonly placeholder = input('Buscar ciudad');
  readonly maxLength = input(80);
  readonly query = model('');
  readonly searchState = input<CitySearchState>(IDLE_CITY_SEARCH);
  readonly resultsTestId = input('city-results');

  readonly queryTyped = output<string>();
  readonly worldSearchRequested = output<string>();
  readonly placeSelected = output<CitySearchResult>();
  readonly cleared = output<void>();

  protected readonly open = signal(false);
  protected readonly showDropdown = computed(
    () => this.open() && this.searchState().status !== 'idle',
  );

  protected onInput(value: string): void {
    this.query.set(value);
    this.open.set(!!value.trim());
    this.queryTyped.emit(value);
  }

  protected onFocus(): void {
    if (this.query().trim() && this.searchState().status !== 'idle') {
      this.open.set(true);
    }
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    const q = this.query().trim();
    if (!q) return;
    this.open.set(true);
    this.worldSearchRequested.emit(q);
  }

  protected select(place: CitySearchResult): void {
    this.open.set(false);
    this.placeSelected.emit(place);
  }

  protected clear(): void {
    this.query.set('');
    this.open.set(false);
    this.cleared.emit();
  }

  protected close(): void {
    this.open.set(false);
  }

  protected onDocumentPointerDown(event: Event): void {
    if (!this.open()) return;
    const target = event.target as Node | null;
    if (target && !this.host.nativeElement.contains(target)) {
      this.open.set(false);
    }
  }
}
