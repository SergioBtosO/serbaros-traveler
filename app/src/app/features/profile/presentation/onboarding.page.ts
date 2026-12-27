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
import { COMMON_TEXTS } from '@/shared/i18n/common.texts';
import { LanguageSelectComponent } from './language-select.component';
import { LanguageSuggestionComponent } from './language-suggestion.component';
import { ONBOARDING_TEXTS } from './onboarding.texts';

/**
 * Portada sin perfil (P01, TV1-016): propuesta de valor, «Qué incluye», «Paso a paso» y «Para grupos»,
 * con el formulario del nombre arriba y abajo. Sin datos reales (ADR-007).
 */
@Component({
  selector: 'tr-onboarding-page',
  imports: [
    TravelerNameFormComponent,
    ThemeToggleComponent,
    BrandLogoComponent,
    SerbarosLogoComponent,
    AccountBannerComponent,
    LanguageSelectComponent,
    LanguageSuggestionComponent,
    ZardButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './onboarding.page.html',
})
export class OnboardingPage {
  protected readonly t = ONBOARDING_TEXTS();
  protected readonly common = COMMON_TEXTS();
  protected readonly store = inject(ProfileStore);
  protected readonly account = inject(AccountStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private readonly bottomForm = viewChild<TravelerNameFormComponent>('bottomForm');

  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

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
