import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import { PlannerStore } from '../planner.store';
import {
  isPhoneLayout,
  MAP_PANEL_SIZES,
  MapPanelComponent,
  type MapPanelSize,
  type MapPanelTab,
} from './map-panel.component';
import { WorldMapComponent } from './world-map.component';

/**
 * Posición del panel según su tamaño: hoja inferior en móvil y panel lateral en escritorio (`lg`).
 * Clases completas y literales para que Tailwind las genere.
 */
const PANEL_BASE =
  'bg-card absolute z-20 flex flex-col overflow-hidden rounded-2xl border shadow-lg transition-[height] duration-300 ease-out max-lg:inset-x-2 max-lg:bottom-[calc(76px+env(safe-area-inset-bottom))] lg:start-4 lg:top-4 lg:w-80';
const PANEL_SIZE: Readonly<Record<MapPanelSize, string>> = {
  map: 'max-lg:h-[6.5rem] lg:h-auto',
  half: 'max-lg:h-[44%] lg:h-[70%]',
  full: 'max-lg:h-[calc(100%-76px-1rem)] lg:h-[calc(100%-2rem)]',
};
/**
 * En móvil, el zoom y el detalle de un origen suben por encima de la hoja y del dock
 * (`--tr-map-inset-bottom`).
 */
const STAGE_INSET: Readonly<Record<MapPanelSize, string>> = {
  map: 'max-lg:[--tr-map-inset-bottom:calc(6.5rem+76px)]',
  half: 'max-lg:[--tr-map-inset-bottom:calc(44%+76px)]',
  full: 'max-lg:[--tr-map-inset-bottom:calc(44%+76px)]',
};

/**
 * Pestaña «Mapa» del Planificador: el mapa ocupa el fondo y encima flota el panel con el selector de
 * rutas, las paradas (con «Ver ruta» y «Ajustar línea») y los orígenes (legacy `#app-sidebar`,
 * l. 120–143). Tocar un nombre del panel centra el mapa en él (`focusCity`, l. 6788). En móvil, el
 * tamaño del panel se cambia desde el dock inferior.
 * Aquí no se pintan países (decisión del PO, 11-dic-2026): los países del viaje salen de sus paradas
 * (RN-30) y se ven en el mapa de Estadísticas.
 */
@Component({
  selector: 'tr-planner-map-page',
  imports: [MapPanelComponent, WorldMapComponent],
  providers: [PlannerStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './planner-map.page.html',
})
export class PlannerMapPage {
  protected readonly store = inject(PlannerStore);
  /** En móvil arranca recogido, como el legacy (`setMobileSheet('collapsed')`, l. 12267). */
  protected readonly panelSize = signal<MapPanelSize>(isPhoneLayout() ? 'map' : 'half');
  protected readonly panelTab = signal<MapPanelTab>('stops');
  /** Casillas del panel: qué se ve en el mapa (no se guardan en el plan). */
  protected readonly showStops = signal(true);
  protected readonly showOrigins = signal(true);
  protected readonly panelClass = computed(() => `${PANEL_BASE} ${PANEL_SIZE[this.panelSize()]}`);
  protected readonly stageInset = computed(() => STAGE_INSET[this.panelSize()]);
  /** Alto del mapa: lo que queda de pantalla bajo las pestañas (sin scroll en esta pestaña). */
  protected readonly stageHeight = signal<number | null>(null);
  /** Margen bajo las pestañas fijas: deja subir la portada sin tapar la parte de arriba del mapa. */
  protected readonly stageOffset = signal(0);
  /** El mapa se crea cuando la cabecera ya se ha recogido: así encuadra con su tamaño definitivo. */
  protected readonly mapReady = signal(false);
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly worldMap = viewChild(WorldMapComponent);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  /** `:tripId` es de la ruta padre (`viajes/:tripId`). */
  private readonly tripId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map((params) => params.get('tripId'))),
    { initialValue: null },
  );

  /**
   * La cabecera del viaje se recoge (como al hacer scroll) y el mapa llena la pantalla desde las
   * pestañas hasta abajo; la página no se desplaza: así el panel queda encima del dock y el zoom no lo
   * toca. Si no cabe (pantalla muy baja), se deja el scroll.
   */
  private fillScreen(): void {
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    let frame = 0;
    // El scroll solo crece: al recogerse la cabecera cambian las medidas y no debe volver a mostrarse.
    let lastScroll = 0;
    const MIN_HEIGHT = 416;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Con la cabecera recogida, el mapa empieza justo bajo las pestañas fijas del Planificador.
        const subnav = document.querySelector<HTMLElement>('[data-testid=planner-subnav]');
        const stickyTop = subnav ? parseFloat(getComputedStyle(subnav).top) || 0 : 0;
        const visibleTop = subnav ? stickyTop + subnav.offsetHeight : 0;
        // Scroll que saca la portada de la vista: aparece la barra resumida del viaje
        // (`trip-workspace`, misma cuenta que su IntersectionObserver).
        const sentinel = document.querySelector<HTMLElement>('[data-testid=hero-sentinel]');
        const headerPx = window.innerWidth >= 1024 ? 84 : 48;
        const naturalTop =
          this.stage().nativeElement.getBoundingClientRect().top +
          window.scrollY -
          this.stageOffset();
        const heroScroll = sentinel
          ? Math.ceil(sentinel.getBoundingClientRect().top + window.scrollY - headerPx + 24)
          : 0;
        const scrollTo = Math.max(lastScroll, heroScroll, Math.round(naturalTop - visibleTop));
        lastScroll = scrollTo;
        this.stageOffset.set(Math.max(0, Math.round(visibleTop + scrollTo - naturalTop)));
        const available = Math.floor(window.innerHeight - visibleTop);
        const fits = available >= MIN_HEIGHT;
        this.stageHeight.set(fits ? available : MIN_HEIGHT);
        root.style.overflow = fits ? 'hidden' : previousOverflow;
        // Tras fijar el alto, sube la cabecera del viaje (se ve la barra resumida).
        requestAnimationFrame(() => {
          if (fits && Math.abs(window.scrollY - scrollTo) > 1) window.scrollTo(0, scrollTo);
          else this.mapReady.set(true); // ya en su sitio (si no, se mide otra vez tras el scroll)
        });
      });
    };
    let observer: ResizeObserver | null = null;
    // Al hacer scroll, la cabecera global se encoge (anima `top`): se vuelve a medir al terminar.
    let settle = 0;
    const afterScroll = () => {
      clearTimeout(settle);
      settle = window.setTimeout(measure, 260);
    };
    afterNextRender(() => {
      measure();
      window.addEventListener('resize', measure, { passive: true });
      window.addEventListener('scroll', afterScroll, { passive: true });
      // La cabecera del viaje cambia de alto al cargar la portada o los datos.
      if (typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(measure);
        observer.observe(document.body);
      }
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', afterScroll);
      observer?.disconnect();
      root.style.overflow = previousOverflow;
    });
  }

  protected focusOn(point: { readonly lat: number; readonly lon: number }): void {
    this.worldMap()?.focusOnPoint(point);
  }

  protected goToMembers(): void {
    void this.router.navigate(['../integrantes'], { relativeTo: this.route });
  }

  protected goToStops(): void {
    void this.router.navigate(['..'], { relativeTo: this.route });
  }

  constructor() {
    // En móvil, el dock alterna mapa completo, media pantalla y lista (en lugar de «+ Parada»).
    const removeToggles = inject(ContextualActionService).registerDockToggles({
      label: 'Tamaño del panel',
      options: MAP_PANEL_SIZES,
      selected: this.panelSize,
      select: (value) => this.panelSize.set(value as MapPanelSize),
    });
    inject(DestroyRef).onDestroy(removeToggles);
    this.fillScreen();
    effect(() => {
      const id = this.tripId();
      if (id) untracked(() => void this.store.open(id as TripId));
    });
  }
}
