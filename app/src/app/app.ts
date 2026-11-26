import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeStore } from '@/features/profile/profile.providers';

/**
 * Raíz de la app: solo el router. El shell (core/shell) envuelve las rutas con Viajero y la portada
 * va a pantalla completa. ThemeStore se crea aquí para aplicar el tema desde el arranque.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<router-outlet />',
})
export class App {
  constructor() {
    inject(ThemeStore);
  }
}
