import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { BrandLogoComponent } from '@/shared/ui/brand-logo.component';
import { ThemeToggleComponent } from './theme-toggle.component';
import { ProfileStore } from './profile.store';
import { profileErrorMessage } from './profile-messages';
import { TravelerNameFormComponent } from './traveler-name-form.component';

interface Feature {
  readonly title: string;
  readonly text: string;
}

/**
 * Portada sin perfil (P01, TV1-016): propuesta de valor, «Qué incluye», «Paso a paso» y «Para grupos»,
 * con el formulario del nombre arriba y abajo. Textos del legacy; sin datos reales (ADR-007).
 */
@Component({
  selector: 'tr-onboarding-page',
  imports: [TravelerNameFormComponent, ThemeToggleComponent, BrandLogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bg-background text-foreground min-h-dvh">
      <header class="mx-auto flex max-w-6xl items-center gap-4 px-4 py-4">
        <a href="#onb-title" class="flex items-center" aria-label="Traveler by Serbaros">
          <tr-brand-logo
            variant="full"
            [height]="null"
            svgClass="h-[52px] lg:h-[60px]"
            decorative
          />
        </a>
        <nav aria-label="Secciones de la portada" class="ms-auto hidden gap-4 text-sm md:flex">
          <a class="hover:underline" href="#land-features">Qué incluye</a>
          <a class="hover:underline" href="#land-how">Paso a paso</a>
          <a class="hover:underline" href="#land-groups">Para grupos</a>
          <a class="hover:underline" href="#land-start" (click)="goToStart($event)">Empezar</a>
        </nav>
        <tr-theme-toggle class="ms-auto md:ms-0" />
      </header>

      <main>
        <section
          class="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-12 text-center"
          aria-labelledby="onb-title"
        >
          <p class="text-tr-acc text-sm font-semibold">Viajes en grupo, sin hojas de cálculo</p>
          <h1 id="onb-title" class="font-display text-3xl font-bold text-balance md:text-5xl">
            Una app para planificar, reservar y repartir tu viaje en grupo
          </h1>
          <p class="text-muted-foreground text-lg text-balance">
            Rutas, orígenes de cada viajero, reservas, agenda y cuentas justas en un mismo lugar. Tú
            pones el destino; Traveler ordena el resto.
          </p>
          <div class="mx-auto w-full max-w-md">
            <tr-traveler-name-form [error]="error()" [busy]="busy()" (submitted)="start($event)" />
          </div>
          <ul class="text-muted-foreground flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
            <li>Gratis</li>
            <li>Solo tu nombre</li>
            <li>Se guarda en tu dispositivo</li>
          </ul>
        </section>

        <section
          id="land-features"
          class="mx-auto max-w-6xl px-4 py-12"
          aria-labelledby="land-features-title"
        >
          <h2 id="land-features-title" class="font-display text-2xl font-bold">
            Todo lo que tu grupo necesita
          </h2>
          <p class="text-muted-foreground mt-1">
            De la primera idea a la última cuenta, sin perder a nadie por el camino.
          </p>
          <ul class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            @for (feature of features; track feature.title) {
              <li class="bg-card rounded-xl border p-4">
                <h3 class="font-semibold">{{ feature.title }}</h3>
                <p class="text-muted-foreground mt-1 text-sm">{{ feature.text }}</p>
              </li>
            }
          </ul>
        </section>

        <section
          id="land-how"
          class="mx-auto max-w-6xl px-4 py-12"
          aria-labelledby="land-how-title"
        >
          <h2 id="land-how-title" class="font-display text-2xl font-bold">Paso a paso</h2>
          <ol class="mt-6 grid gap-4 md:grid-cols-3">
            @for (step of steps; track step.title; let i = $index) {
              <li class="bg-card rounded-xl border p-4">
                <span class="text-tr-acc font-display text-2xl font-bold" aria-hidden="true">{{
                  i + 1
                }}</span>
                <h3 class="font-semibold">{{ step.title }}</h3>
                <p class="text-muted-foreground mt-1 text-sm">{{ step.text }}</p>
              </li>
            }
          </ol>
        </section>

        <section
          id="land-groups"
          class="mx-auto max-w-6xl px-4 py-12"
          aria-labelledby="land-groups-title"
        >
          <h2 id="land-groups-title" class="font-display text-2xl font-bold">
            Pensado para grupos que salen de sitios distintos
          </h2>
          <p class="text-muted-foreground mt-2 max-w-3xl">
            Un ejemplo: 10 amigos, 6 desde Medellín, 2 desde Bruselas y 2 que viven en Madrid. Se
            encuentran en Madrid, recorren Europa y cada uno vuelve a su casa, o a donde quiera.
          </p>
        </section>

        <section
          id="land-start"
          class="mx-auto flex max-w-xl flex-col gap-4 px-4 py-12 text-center"
          aria-labelledby="land-start-title"
        >
          <h2 id="land-start-title" class="font-display text-2xl font-bold">
            ¿Listo para planificar tu próximo viaje en la mitad de tiempo?
          </h2>
          <tr-traveler-name-form
            #bottomForm
            [error]="error()"
            [busy]="busy()"
            (submitted)="start($event)"
          />
        </section>
      </main>

      <footer class="text-muted-foreground flex flex-col items-center gap-2 px-4 py-8 text-sm">
        <tr-brand-logo variant="compact" [height]="40" decorative />
        <span>© 2026 Serbaros Developing Technology</span>
      </footer>
    </div>
  `,
})
export class OnboardingPage {
  private readonly store = inject(ProfileStore);
  private readonly router = inject(Router);
  private readonly bottomForm = viewChild.required<TravelerNameFormComponent>('bottomForm');

  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly features: readonly Feature[] = [
    {
      title: 'Hasta 3 rutas por viaje',
      text: 'Compara alternativas con paradas, noches y kilómetros, y elige una para la agenda.',
    },
    {
      title: 'Orígenes y destino',
      text: 'Cada uno sale de su ciudad y se une en el punto de encuentro. La llegada y el regreso se calculan solos.',
    },
    {
      title: 'Reservas desde la ruta',
      text: 'Alojamiento y transporte se generan con el número real de personas en cada parada.',
    },
    {
      title: 'Agenda día a día',
      text: 'Quién llega, quién se despide y qué toca cada día, con notas y fotos del viaje.',
    },
    {
      title: 'Cuentas justas',
      text: 'Cada gasto se reparte solo entre quienes estaban. El Balance te dice quién paga a quién.',
    },
    {
      title: 'Grupos y parejas',
      text: 'Agrupa por origen, pareja, familia o habitación y ve el saldo de cada grupo.',
    },
  ];

  protected readonly steps: readonly Feature[] = [
    { title: 'Crea tu perfil', text: 'Solo tu nombre. Todo se guarda en este dispositivo.' },
    {
      title: 'Dibuja la ruta',
      text: 'Añade paradas, orígenes y el destino de encuentro. Invita a tu grupo.',
    },
    {
      title: 'Reserva, viaja y liquida',
      text: 'Sigue las reservas, vive la agenda y cierra las cuentas sin discusiones.',
    },
  ];

  protected async start(name: string): Promise<void> {
    this.busy.set(true);
    let result: Awaited<ReturnType<ProfileStore['start']>>;
    try {
      result = await this.store.start(name);
    } catch {
      this.error.set(profileErrorMessage({ code: 'PROFILE_UNAVAILABLE', message: '' }));
      return;
    } finally {
      this.busy.set(false);
    }
    if (!result.ok) {
      this.error.set(profileErrorMessage(result.error));
      return;
    }
    this.error.set(null);
    await this.router.navigateByUrl('/', { state: { welcomed: true } });
  }

  protected goToStart(event: Event): void {
    event.preventDefault();
    this.bottomForm().focus();
  }
}
