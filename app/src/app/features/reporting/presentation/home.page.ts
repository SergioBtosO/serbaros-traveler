import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ZardButtonComponent } from '@/shared/components/button';
import { DashboardStore } from './dashboard.store';
import { LoadStateComponent } from './load-state.component';
import { NEW_TRIP_LINK, reloadOnNavigation } from './modal-links';
import { TripCardComponent } from './trip-card.component';

/** Dashboard · Inicio (P02, TV1-017): 5 KPI globales, viajes recientes y accesos a los módulos. */
@Component({
  selector: 'tr-home-page',
  imports: [
    RouterLink,
    CurrencyPipe,
    DecimalPipe,
    ZardButtonComponent,
    LoadStateComponent,
    TripCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto flex max-w-6xl flex-col gap-6 p-4 md:p-6">
      @if (welcomeNotice() && store.travelerName(); as name) {
        <p
          role="status"
          data-testid="welcome-notice"
          class="bg-card flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
        >
          <span>Hola, {{ name }}. Crea tu primer viaje cuando quieras.</span>
          <button
            type="button"
            class="text-muted-foreground hover:text-foreground text-xs underline"
            (click)="welcomeNotice.set(false)"
          >
            Ocultar
          </button>
        </p>
      }

      <section
        class="flex flex-col gap-3 md:flex-row md:items-end md:justify-between"
        aria-labelledby="home-welcome"
      >
        <div>
          <h2 id="home-welcome" class="font-display text-2xl font-bold">
            Hola, {{ store.travelerName() ?? 'Viajero' }}
          </h2>
          <p class="text-muted-foreground">
            Controla tus viajes, rutas, integrantes y finanzas desde un solo panel.
          </p>
        </div>
        <div class="flex gap-2">
          <a z-button zType="outline" routerLink="/viajes">Ver viajes</a>
          <a z-button [routerLink]="newTrip">Nuevo viaje</a>
        </div>
      </section>

      <tr-load-state [state]="store.state()" (retry)="store.load()">
        @let s = store.summary();
        <section aria-label="Resumen de tus viajes">
          <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div class="bg-card rounded-xl border p-4">
              <dt class="text-muted-foreground text-sm">Países únicos</dt>
              <dd class="font-display text-2xl font-bold">{{ s.uniqueCountries }}</dd>
              <dd class="text-muted-foreground text-xs">{{ s.worldPercent }}% del mundo</dd>
            </div>
            <div class="bg-card rounded-xl border p-4">
              <dt class="text-muted-foreground text-sm">Viajes</dt>
              <dd class="font-display text-2xl font-bold">{{ s.trips }}</dd>
              <dd class="text-muted-foreground text-xs">
                {{ s.travelers }} {{ s.travelers === 1 ? 'integrante' : 'integrantes' }} · Guardados
                en tu dispositivo
              </dd>
            </div>
            <div class="bg-card rounded-xl border p-4">
              <dt class="text-muted-foreground text-sm">Paradas y noches</dt>
              <dd class="font-display text-2xl font-bold">{{ s.stops }}</dd>
              <dd class="text-muted-foreground text-xs">
                {{ s.nights }} noches · Destinos registrados
              </dd>
            </div>
            <div class="bg-card rounded-xl border p-4">
              <dt class="text-muted-foreground text-sm">Distancia total</dt>
              <dd class="font-display text-2xl font-bold">
                {{ s.distanceKm | number: '1.0-0' }} km
              </dd>
              <dd class="text-muted-foreground text-xs">Suma de rutas conectadas</dd>
            </div>
            <div class="bg-card rounded-xl border p-4">
              <dt class="text-muted-foreground text-sm">Coste estimado por persona</dt>
              <dd class="font-display text-2xl font-bold">
                {{ s.perPersonEurCents / 100 | currency: 'EUR' : 'symbol' : '1.0-0' }}
              </dd>
              <dd class="text-muted-foreground text-xs">
                Grupo est.: {{ s.groupTotalEurCents / 100 | currency: 'EUR' : 'symbol' : '1.0-0' }}
              </dd>
            </div>
          </dl>
        </section>

        <section class="mt-6" aria-labelledby="home-recent">
          <div class="flex items-center justify-between">
            <h2 id="home-recent" class="font-display text-lg font-bold">Viajes recientes</h2>
            <a class="text-sm hover:underline" routerLink="/viajes">Ver todos</a>
          </div>
          @if (s.recent.length) {
            <ul class="mt-3 grid gap-3 sm:grid-cols-2">
              @for (trip of s.recent; track trip.id) {
                <li><tr-trip-card variant="recent" [trip]="trip" /></li>
              }
            </ul>
          } @else {
            <p
              class="text-muted-foreground mt-3 rounded-xl border border-dashed py-6 text-center text-sm"
            >
              Aún no tienes viajes creados.
            </p>
          }
        </section>
      </tr-load-state>

      <section aria-labelledby="home-modules">
        <h2 id="home-modules" class="font-display text-lg font-bold">Explorar módulos</h2>
        <ul class="mt-3 grid gap-3 md:grid-cols-3">
          @for (module of modules; track module.path) {
            <li>
              <a
                class="bg-card hover:border-primary block rounded-xl border p-4 transition-colors"
                [routerLink]="module.path"
              >
                <span class="font-semibold">{{ module.title }}</span>
                <span class="text-muted-foreground block text-sm">{{ module.text }}</span>
              </a>
            </li>
          }
        </ul>
      </section>
    </div>
  `,
})
export class HomePage implements OnInit {
  protected readonly store = inject(DashboardStore);
  protected readonly welcomeNotice = signal(false);
  protected readonly newTrip = NEW_TRIP_LINK;
  protected readonly modules = [
    { path: '/viajes', title: 'Viajes', text: 'Lista de viajes y acceso al Planificador' },
    { path: '/finanzas', title: 'Finanzas', text: 'Presupuestos, metas y gasto grupal' },
    {
      path: '/estadisticas',
      title: 'Estadísticas',
      text: 'Países acumulados y medios de transporte',
    },
  ] as const;

  constructor() {
    const router = inject(Router);
    const nav = router.currentNavigation() ?? router.lastSuccessfulNavigation();
    const navState = nav?.extras.state as { welcomed?: boolean } | undefined;
    if (navState?.welcomed) this.welcomeNotice.set(true);
    reloadOnNavigation(() => this.store.refresh());
  }

  ngOnInit(): void {
    void this.store.load();
  }
}
