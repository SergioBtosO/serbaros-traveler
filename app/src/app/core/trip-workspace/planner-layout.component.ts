import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/**
 * Subpestañas del Planificador (TV1-029, legacy `#workspace-mode-bar`, l. 2386): «Mapa y rutas»
 * (planning), «Integrantes» y «Grupos» (trips). Cada una tiene su URL y solo la primera carga el mapa.
 */
@Component({
  selector: 'tr-planner-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav aria-label="Secciones del Planificador" class="mb-4 border-b">
      <ul class="flex gap-1 overflow-x-auto">
        @for (tab of tabs; track tab.path) {
          <li>
            <a
              class="text-muted-foreground hover:text-foreground -mb-px inline-flex min-h-10 items-center border-b-2 border-transparent px-3 text-sm whitespace-nowrap"
              [routerLink]="tab.path"
              routerLinkActive="border-primary! text-foreground! font-semibold"
              [routerLinkActiveOptions]="{ exact: true }"
              #rla="routerLinkActive"
              [attr.aria-current]="rla.isActive ? 'page' : null"
              >{{ tab.label }}</a
            >
          </li>
        }
      </ul>
    </nav>
    <router-outlet />
  `,
})
export default class PlannerLayoutComponent {
  protected readonly tabs = [
    { path: './', label: 'Mapa y rutas' },
    { path: 'integrantes', label: 'Integrantes' },
    { path: 'grupos', label: 'Grupos' },
  ];
}
