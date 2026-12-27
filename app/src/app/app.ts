import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LegacyDataNoticeComponent } from '@/features/data-portability/ui';
import { LanguageStore, ThemeStore } from '@/features/profile/profile.providers';
import { EnvironmentRibbonComponent } from './core/environment/environment-ribbon.component';

/**
 * Raíz de la app: solo el router. El shell (core/shell) envuelve las rutas con Viajero y la portada
 * va a pantalla completa. ThemeStore y LanguageStore se crean aquí para actuar desde el arranque. El aviso de
 * datos de la versión anterior (D-30) se muestra aquí para que salga también en la portada.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, LegacyDataNoticeComponent, EnvironmentRibbonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // El aviso de datos de la versión anterior (D-30) va diferido: fuera del bundle inicial (ADR-023).
  // La franja de entorno (development/staging) también sale en la portada.
  template: `
    <tr-environment-ribbon />
    @defer (on idle) {
      <tr-legacy-data-notice />
    }
    <router-outlet />
  `,
})
export class App {
  constructor() {
    inject(ThemeStore);
    inject(LanguageStore);
  }
}
