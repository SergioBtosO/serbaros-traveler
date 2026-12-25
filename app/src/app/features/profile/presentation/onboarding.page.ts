import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BrandLogoComponent } from '@/shared/ui/brand-logo.component';
import { SerbarosLogoComponent } from '@/shared/ui/serbaros-logo.component';
import { ZardButtonComponent } from '@/shared/components/button';
import { AccountBannerComponent } from './account-banner.component';
import { AccountStore } from './account.store';
import { ThemeToggleComponent } from './theme-toggle.component';
import { ProfileStore } from './profile.store';
import { profileErrorMessage } from './profile-messages';
import { afterWelcome } from './traveler.guards';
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
  imports: [
    TravelerNameFormComponent,
    ThemeToggleComponent,
    BrandLogoComponent,
    SerbarosLogoComponent,
    AccountBannerComponent,
    ZardButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './onboarding.page.html',
})
export class OnboardingPage {
  protected readonly store = inject(ProfileStore);
  protected readonly account = inject(AccountStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private readonly bottomForm = viewChild<TravelerNameFormComponent>('bottomForm');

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

  /** Primera vez con la cuenta: el nombre se guarda en ella y, si hace falta, crea el Viajero. */
  protected async nameAccount(name: string): Promise<void> {
    this.busy.set(true);
    try {
      const renamed = await this.account.rename(name);
      if (!renamed.ok) return this.error.set(profileErrorMessage(renamed.error));
      this.error.set(null);
      // El guard crea el Viajero si este dispositivo no lo tiene. Si lo tiene, se le cambia el nombre.
      if (renamed.value.name) this.store.renameOnEntry(renamed.value.name);
      const volver = this.route.snapshot.queryParamMap.get('volver');
      await this.router.navigateByUrl(afterWelcome(volver), { state: { welcomed: true } });
    } finally {
      this.busy.set(false);
    }
  }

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
      if (result.error.code === 'TRAVELER_ALREADY_STARTED' && (await this.enterExisting())) return;
      this.error.set(profileErrorMessage(result.error));
      return;
    }
    this.error.set(null);
    await this.router.navigateByUrl('/', { state: { welcomed: true } });
  }

  /**
   * El dispositivo ya tiene Viajero aunque esta sesión creía que no (otra pestaña lo creó, o la
   * primera lectura falló). En vez de bloquear la portada, se relee el perfil y se entra en la app,
   * sin el estado de bienvenida porque el Viajero no es nuevo. Devuelve false si no se pudo leer.
   */
  private async enterExisting(): Promise<boolean> {
    if (!(await this.store.reload())) return false;
    this.error.set(null);
    await this.router.navigateByUrl('/');
    return true;
  }

  protected goToStart(event: Event): void {
    event.preventDefault();
    this.bottomForm()?.focus();
  }

  /**
   * Salta a una sección de la portada sin salir de la página. Un `href="#…"` se resolvería contra
   * `<base href="/">` (`/#…`) y recargaría la app desde la raíz; por eso se cancela la navegación y
   * se desplaza a mano, respetando `prefers-reduced-motion`. El foco va al título para el lector de
   * pantalla y el teclado.
   */
  protected goToSection(event: Event, headingId: string): void {
    const heading = this.document.getElementById(headingId);
    if (!heading) return;
    event.preventDefault();
    const reduce = this.document.defaultView?.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    heading.scrollIntoView?.({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    heading.focus({ preventScroll: true });
  }
}
