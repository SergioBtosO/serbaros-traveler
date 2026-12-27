import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ScrollFadeDirective } from '@/shared/ui/scroll-fade.directive';
import { TripPermissions } from '@/shared/ui/trip-permissions.service';
import { PAGE_TEXTS } from '@/shared/i18n/page.texts';
import { TRIP_WORKSPACE_TEXTS } from './trip-workspace.texts';

const PAGES = PAGE_TEXTS();
const TABS = [
  { path: 'resumen', label: PAGES.summary },
  { path: './', label: PAGES.routes },
  { path: 'mapa', label: PAGES.map },
  { path: 'integrantes', label: PAGES.members },
  { path: 'grupos', label: PAGES.groups },
  { path: 'presupuesto', label: PAGES.budget },
];

/**
 * Subpestañas del Planificador (TV1-029, legacy `#workspace-mode-bar`, l. 2386): «Resumen» (P08), «Mapa y rutas»
 * (planning), «Integrantes» y «Grupos» (trips) y «Presupuesto» (planning, TV1-030). Cada una tiene su URL y solo la primera carga el mapa.
 */
@Component({
  selector: 'tr-planner-layout',
  imports: [ScrollFadeDirective, RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- contain:inline-size: pestañas sticky alineadas bajo barra global + barra resumida del viaje. -->
    <nav
      [attr.aria-label]="t.plannerSections"
      data-testid="planner-subnav"
      class="bg-background/95 border-border/80 sticky top-[calc(var(--tr-mobile-header-offset,3rem)+54px)] z-10 -mx-4 mb-2 border-b px-4 py-1.5 backdrop-blur-md transition-[top] duration-200 [contain:inline-size] lg:top-[144px] lg:mx-0 lg:mb-4 lg:px-0 lg:py-0"
    >
      <!-- En móvil las pestañas se desvanecen a la derecha en vez de cortarse en seco. -->
      <ul trScrollFade class="no-scrollbar flex gap-2 overflow-x-auto max-lg:pe-7 lg:gap-1">
        @for (tab of tabs(); track tab.path) {
          <li>
            <a
              class="text-muted-foreground hover:text-foreground border-border inline-flex min-h-11 items-center rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-colors lg:-mb-px lg:min-h-11 lg:rounded-none lg:border-0 lg:border-b-2 lg:border-transparent lg:px-3 lg:text-sm lg:font-normal"
              [routerLink]="tab.path"
              routerLinkActive="bg-primary/10! text-teal-800! dark:text-primary! border-primary/50! font-semibold lg:bg-transparent! lg:text-foreground! lg:border-primary!"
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
  private readonly access = inject(TripPermissions);
  protected readonly t = TRIP_WORKSPACE_TEXTS();
  /** «Accesos» solo existe en los viajes de la cuenta (TV2-021). */
  protected readonly tabs = computed(() =>
    this.access.role() === null ? TABS : [...TABS, { path: 'accesos', label: PAGES.access }],
  );
}
