import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LegacyDataNoticeComponent } from '@/features/data-portability/ui';
import { ThemeStore } from '@/features/profile/profile.providers';

/**
 * Raíz de la app: solo el router. El shell (core/shell) envuelve las rutas con Viajero y la portada
 * va a pantalla completa. ThemeStore se crea aquí para aplicar el tema desde el arranque. El aviso de
 * datos de la versión anterior (D-30) se muestra aquí para que salga también en la portada.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, LegacyDataNoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // El aviso de datos de la versión anterior (D-30) va diferido: fuera del bundle inicial (ADR-023).
  template: `
    @defer (on idle) {
      <tr-legacy-data-notice />
    }
    <router-outlet />
  `,
})
export class App {
  constructor() {
    inject(ThemeStore);
  }
}
