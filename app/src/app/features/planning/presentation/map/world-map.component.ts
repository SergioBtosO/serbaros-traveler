import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideExpand,
  lucideMenu,
  lucideMinus,
  lucidePlus,
  lucideRefreshCw,
  lucideX,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { D3WorldMapRenderer } from './d3-world-map-renderer';
import {
  INITIAL_VIEWPORT,
  MAP_PROJECTION_LABELS,
  MAP_PROJECTIONS,
  MAP_ZOOM_MAX,
  MAP_ZOOM_MIN,
  MAP_ZOOM_STEP,
  type CountryDescriber,
  type CountryHover,
  type CountryTooltip,
  DEFAULT_MAP_ROUTE_STYLE,
  type MapCountry,
  type MapLeg,
  type MapOrigin,
  type MapProjection,
  type MapRouteStyle,
  type MapStop,
  type MapViewport,
} from './map-view-model';
import { WORLD_ATLAS_LOADER } from './world-atlas';
import {
  WORLD_MAP_RENDERER,
  type WorldMapRenderer,
  type WorldMapRendererFactory,
} from './world-map-renderer';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';

type MapStatus = 'loading' | 'ready' | 'error';

const prefersReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Sin quien lo describa, el tooltip muestra el nombre del atlas. */
const ATLAS_NAME: CountryDescriber = (country) => ({
  title: country.nameEn,
  detail: '',
  color: null,
});

/** Tolerancia al comparar el zoom con sus límites (las transiciones dejan decimales). */
const ZOOM_EPSILON = 1e-3;

/**
 * Mapa del mundo del Planificador (TV1-025, TV1-026). Angular es dueño del `<svg>`, de los controles y
 * del ciclo de vida; el motor (`WorldMapRenderer`, D3 en V1 según ADR-004) solo dibuja dentro y se
 * destruye con el componente. Sin estilos encapsulados: D3 crea los trazados fuera de la plantilla.
 */
@Component({
  selector: 'tr-world-map',
  imports: [NgIcon, ZardButtonComponent],
  viewProviders: [
    provideIcons({
      lucidePlus,
      lucideMinus,
      lucideExpand,
      lucideMenu,
      lucideRefreshCw,
      lucideX,
    }),
  ],
  providers: [
    {
      provide: WORLD_MAP_RENDERER,
      useFactory: (): WorldMapRendererFactory => () =>
        new D3WorldMapRenderer({ animationMs: prefersReducedMotion() ? 0 : 300 }),
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'tr-world-map block' },
  templateUrl: './world-map.component.html',
  styleUrl: './world-map.component.css',
})
export class WorldMapComponent {
  protected readonly access = inject(TripPermissions);
  /** Clave del país → color (países pintados del plan). */
  /** Con borde y esquinas de tarjeta; sin ellos, el mapa hace de fondo de la pantalla. */
  readonly framed = input(true);
  /** Menú «Tipo de mapa» y zoom. El mini-mapa de Rutas va sin ellos. */
  readonly controls = input(true);
  readonly paintedCountries = input<ReadonlyMap<string, string>>(new Map());
  /** Pines de las paradas de la ruta en edición (TV1-027). */
  readonly stops = input<readonly MapStop[]>([]);
  /** Líneas de ruta (TV1-028): tramos conectados de la ruta en edición y cómo se dibujan. */
  readonly legs = input<readonly MapLeg[]>([]);
  readonly routeStyle = input<MapRouteStyle>(DEFAULT_MAP_ROUTE_STYLE);
  /** Orígenes del viaje (TV1-029). La pantalla decide si se ven (panel «Orígenes»). */
  readonly origins = input<readonly MapOrigin[]>([]);
  /** Texto del tooltip de cada país (TV1-027). Se vuelve a pedir al repintar, así refleja el cambio. */
  readonly describeCountry = input<CountryDescriber>(ATLAS_NAME);
  readonly countryClicked = output<MapCountry>();
  /** Navega a la subpestaña «Integrantes» desde el popover de un marcador de origen. */
  readonly editMembersClicked = output<void>();

  protected readonly projections = MAP_PROJECTIONS;
  protected readonly projectionLabels = MAP_PROJECTION_LABELS;
  protected readonly projection = signal<MapProjection>('naturalEarth');
  /** Menú «Tipo de mapa» (hamburguesa) con las proyecciones. */
  protected readonly projectionMenuOpen = signal(false);
  protected readonly status = signal<MapStatus>('loading');
  protected readonly viewport = signal<MapViewport>(INITIAL_VIEWPORT);
  protected readonly canZoomIn = computed(
    () => this.status() === 'ready' && this.viewport().zoom < MAP_ZOOM_MAX - ZOOM_EPSILON,
  );
  private readonly hover = signal<(CountryHover & { target: 'country' | 'stop' | 'leg' }) | null>(
    null,
  );
  protected readonly selectedOriginPopover = signal<{
    readonly origin: MapOrigin;
    readonly x: number;
    readonly y: number;
  } | null>(null);
  private lastFitKey = '';
  private readonly names = signal<ReadonlyMap<string, string>>(new Map());
  /** Tooltip del país bajo el puntero y su posición acotada al contenedor (legacy `#map-tooltip`). */
  protected readonly tooltip = computed<
    (CountryTooltip & { x: number; y: number; flipBelow: boolean }) | null
  >(() => {
    const hover = this.hover();
    if (!hover) return null;
    const width = this.frame().nativeElement.clientWidth || 360;
    const clampedX = Math.min(Math.max(hover.x, 96), Math.max(96, width - 96));
    const flipBelow = hover.y < 76;
    const clampedY = Math.max(12, hover.y);
    if (hover.target === 'leg') {
      const leg = this.legs().find((l) => l.id === hover.key);
      return leg ? { ...leg.tooltip, x: clampedX, y: clampedY, flipBelow } : null;
    }
    if (hover.target === 'stop') {
      const pin =
        this.stops().find((s) => s.id === hover.key) ??
        this.origins().find((o) => o.id === hover.key);
      return pin ? { ...pin.tooltip, x: clampedX, y: clampedY, flipBelow } : null;
    }
    const nameEn = this.names().get(hover.key);
    if (nameEn === undefined) return null;
    this.paintedCountries(); // depende de los países pintados: el tooltip cambia al pintar
    return {
      ...this.describeCountry()({ key: hover.key, nameEn }),
      x: clampedX,
      y: clampedY,
      flipBelow,
    };
  });
  protected readonly canZoomOut = computed(
    () => this.status() === 'ready' && this.viewport().zoom > MAP_ZOOM_MIN + ZOOM_EPSILON,
  );

  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private readonly loadAtlas = inject(WORLD_ATLAS_LOADER);
  private readonly createRenderer = inject(WORLD_MAP_RENDERER);

  private renderer: WorldMapRenderer | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private resizeFrame = 0;
  private destroyed = false;
  private readonly onWindowResize = () => this.scheduleResize();

  constructor() {
    afterNextRender(() => void this.load());
    effect(() => {
      const origins = this.origins();
      const stops = this.stops();
      const model = {
        projection: this.projection(),
        paintedCountries: this.paintedCountries(),
        stops,
        legs: this.legs(),
        routeStyle: this.routeStyle(),
        origins,
      };
      if (this.status() === 'ready') {
        this.renderer?.render(model);
        const fitKey = `${stops.map((s) => s.id).join(',')}|${origins.map((o) => o.id).join(',')}`;
        if (fitKey !== this.lastFitKey) {
          this.lastFitKey = fitKey;
          const points = [...stops, ...origins];
          if (points.length > 0) {
            this.renderer?.fitBounds?.(points);
          }
        }
      }
    });
    // Si el origen del popover deja de verse (el panel oculta los orígenes), se cierra.
    effect(() => {
      const open = this.selectedOriginPopover();
      if (open && !this.origins().some((o) => o.id === open.origin.id)) {
        this.selectedOriginPopover.set(null);
      }
    });
    inject(DestroyRef).onDestroy(() => this.teardown());
  }

  protected closeOriginPopover(): void {
    this.selectedOriginPopover.set(null);
  }

  protected selectProjection(projection: MapProjection): void {
    this.projection.set(projection);
    this.projectionMenuOpen.set(false);
  }

  protected zoomIn(): void {
    this.renderer?.zoomBy(MAP_ZOOM_STEP);
  }

  protected zoomOut(): void {
    this.renderer?.zoomBy(1 / MAP_ZOOM_STEP);
  }

  protected resetView(): void {
    this.renderer?.resetView();
  }

  focusOnPoint(point: { readonly lat: number; readonly lon: number }): void {
    this.renderer?.focusOn(point);
  }

  protected retry(): void {
    if (this.status() === 'error') void this.load();
  }

  private async load(): Promise<void> {
    this.status.set('loading');
    try {
      const countries = await this.loadAtlas();
      if (this.destroyed) return;
      const names = new Map(countries.map((c) => [c.key, c.nameEn]));
      this.names.set(names);
      const renderer = this.createRenderer();
      renderer.mount(this.svg().nativeElement, countries, {
        countryClicked: (key) => {
          this.selectedOriginPopover.set(null);
          const nameEn = names.get(key);
          if (nameEn !== undefined) this.countryClicked.emit({ key, nameEn });
        },
        countryHovered: (hover) => this.hover.set(hover && { ...hover, target: 'country' }),
        stopHovered: (hover) => this.hover.set(hover && { ...hover, target: 'stop' }),
        legHovered: (hover) => this.hover.set(hover && { ...hover, target: 'leg' }),
        originClicked: (hover) => {
          const origin = this.origins().find((o) => o.id === hover.key);
          if (origin) {
            this.hover.set(null);
            const width = this.frame().nativeElement.clientWidth || 360;
            const clampedX = Math.min(Math.max(hover.x, 136), Math.max(136, width - 136));
            this.selectedOriginPopover.set({ origin, x: clampedX, y: hover.y });
          }
        },
        viewportChanged: (viewport) => this.viewport.set(viewport),
      });
      this.renderer = renderer;
      this.observeSize();
      this.status.set('ready');
    } catch {
      if (!this.destroyed) this.status.set('error');
    }
  }

  /** Redibuja al cambiar el tamaño del panel, la ventana o la orientación (legacy l. 12250). */
  private observeSize(): void {
    this.applySize();
    if (typeof ResizeObserver === 'function') {
      this.resizeObserver = new ResizeObserver(() => this.scheduleResize());
      this.resizeObserver.observe(this.frame().nativeElement);
    } else {
      window.addEventListener('resize', this.onWindowResize, { passive: true });
    }
  }

  private scheduleResize(): void {
    cancelAnimationFrame(this.resizeFrame);
    this.resizeFrame = requestAnimationFrame(() => this.applySize());
  }

  private applySize(): void {
    const { clientWidth, clientHeight } = this.frame().nativeElement;
    if (clientWidth > 0 && clientHeight > 0) this.renderer?.resize(clientWidth, clientHeight);
  }

  private teardown(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.resizeFrame);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.onWindowResize);
    this.renderer?.destroy();
    this.renderer = null;
  }
}
