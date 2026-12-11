import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCalendarCheck, lucideCheck, lucideChevronDown, lucideRoute } from '@ng-icons/lucide';
import { ZardBadgeComponent } from '@/shared/components/badge';
import type { RouteId } from '@/shared/kernel/domain/ids';
import { ScrollFadeDirective } from '@/shared/ui/scroll-fade.directive';

/** Lo que el selector necesita de cada ruta. */
export interface PickerRoute {
  readonly id: RouteId;
  readonly name: string;
  readonly editing: boolean;
  readonly agenda: boolean;
  /** «4 paradas · 8 noches · 1.342 km»: se ve en la lista del desplegable. */
  readonly summary?: string;
}

/**
 * `responsive`: desplegable en móvil y escritorio, carril de píldoras en tablet.
 * `dropdown`: siempre desplegable (paneles estrechos, como el del mapa).
 */
export type RoutePickerMode = 'responsive' | 'dropdown';

/** Alto aproximado de la lista abierta, para decidir si cabe debajo del botón. */
const LIST_ROOM_PX = 240;

/**
 * Selector de la ruta en edición, compartido por Rutas, Mapa y Presupuesto. El nombre largo se
 * recorta en una sola fila; la lista del desplegable lo muestra completo. La lista va en posición
 * fija, así no la recorta un panel con `overflow: hidden`, y se abre hacia arriba si no cabe debajo.
 */
@Component({
  selector: 'tr-route-picker',
  imports: [NgIcon, ScrollFadeDirective, ZardBadgeComponent],
  viewProviders: [
    provideIcons({ lucideCalendarCheck, lucideCheck, lucideChevronDown, lucideRoute }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block min-w-0',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
    '(window:resize)': 'close()',
    '(window:scroll)': 'close()',
  },
  templateUrl: './route-picker.component.html',
})
export class RoutePickerComponent {
  readonly routes = input.required<readonly PickerRoute[]>();
  /** La ruta de agenda está aprobada: su icono va en verde; si no, en ámbar. */
  readonly agendaApproved = input(false);
  readonly mode = input<RoutePickerMode>('responsive');
  readonly label = input('Rutas del viaje');
  readonly picked = output<RouteId>();

  protected readonly open = signal(false);
  /** Posición fija de la lista, calculada al abrir a partir del botón. */
  protected readonly listStyle = signal<Record<string, string>>({});
  private readonly root = viewChild<ElementRef<HTMLElement>>('picker');
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly current = computed(
    () => this.routes().find((r) => r.editing) ?? this.routes()[0],
  );
  protected readonly agendaIconClass = computed(() =>
    this.agendaApproved()
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-amber-600 dark:text-amber-400',
  );
  protected readonly agendaBadgeClass =
    'rounded-full border-amber-500/40 bg-amber-500/15 px-1.5 py-0 text-[10px] font-semibold text-amber-800 dark:text-amber-300';

  protected toggle(): void {
    if (this.open()) this.close();
    else this.show();
  }

  protected openFromKey(event: Event): void {
    event.preventDefault();
    this.show();
  }

  close(): void {
    this.open.set(false);
  }

  protected pick(route: PickerRoute): void {
    this.close();
    this.trigger()?.nativeElement.focus();
    if (!route.editing) this.picked.emit(route.id);
  }

  protected selectFromRail(route: PickerRoute): void {
    if (!route.editing) this.picked.emit(route.id);
  }

  /** Enter/Espacio eligen; flechas recorren las opciones. */
  protected onOptionKey(event: KeyboardEvent, route: PickerRoute, index: number): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.pick(route);
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const options = this.root()?.nativeElement.querySelectorAll<HTMLElement>('[role=option]');
    if (options?.length) options[(index + step + options.length) % options.length].focus();
  }

  /** Flechas entre las píldoras del carril (legacy, l. 13496). */
  protected onTabKey(event: KeyboardEvent, index: number): void {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const tabs = (event.currentTarget as HTMLElement)
      .closest('[role=tablist]')
      ?.querySelectorAll<HTMLElement>('[role=tab]');
    if (!tabs?.length) return;
    tabs[(index + step + tabs.length) % tabs.length].focus();
  }

  /** Un clic fuera del selector lo cierra. */
  protected onDocumentClick(event: Event): void {
    if (!this.open()) return;
    const host = this.root()?.nativeElement;
    if (host && !host.contains(event.target as Node)) this.close();
  }

  private show(): void {
    const button = this.trigger()?.nativeElement;
    if (button && typeof window !== 'undefined') {
      const rect = button.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom;
      const style: Record<string, string> = {
        left: `${Math.round(rect.left)}px`,
        width: `${Math.round(rect.width)}px`,
      };
      if (below < LIST_ROOM_PX && rect.top > below) {
        style['bottom'] = `${Math.round(window.innerHeight - rect.top + 6)}px`;
      } else {
        style['top'] = `${Math.round(rect.bottom + 6)}px`;
      }
      this.listStyle.set(style);
    }
    this.open.set(true);
    queueMicrotask(() =>
      this.root()
        ?.nativeElement.querySelector<HTMLElement>('[role=option][aria-selected=true]')
        ?.focus({ preventScroll: true }),
    );
  }
}
