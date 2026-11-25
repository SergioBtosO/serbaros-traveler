import { ChangeDetectionStrategy, Component, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCalendarDays,
  lucideChevronDown,
  lucideHouse,
  lucideMap,
  lucideTicket,
  lucideUser,
  lucideWallet,
} from '@ng-icons/lucide';
import { filter } from 'rxjs';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDropdownImports } from '@/shared/components/dropdown';
import { ZardSidebarImports, ZardSidebarProviderComponent } from '@/shared/components/sidebar';
import { ThemeToggleComponent } from '@/features/profile/ui';
import { NAV_ITEMS } from './core/shell/nav-items';

/** Shell responsive de S01: sidebar de Zard (drawer en móvil), cabecera y navegación placeholder. */
@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NgIcon,
    ZardButtonComponent,
    ...ZardSidebarImports,
    ...ZardDropdownImports,
    ThemeToggleComponent,
  ],
  viewProviders: [
    provideIcons({
      lucideHouse,
      lucideMap,
      lucideTicket,
      lucideCalendarDays,
      lucideWallet,
      lucideUser,
      lucideChevronDown,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
})
export class App {
  protected readonly nav = NAV_ITEMS;
  private readonly sidebar = viewChild.required(ZardSidebarProviderComponent);

  constructor() {
    // En móvil el sidebar es un drawer: se cierra al completar cada navegación.
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.sidebar().sidebarService.setOpenMobile(false));
  }
}
