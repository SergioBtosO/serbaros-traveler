import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  inject,
  type OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideBell,
  lucideChartColumn,
  lucideChevronDown,
  lucideHouse,
  lucideLogOut,
  lucidePlane,
  lucidePlus,
  lucideUser,
  lucideWallet,
} from '@ng-icons/lucide';
import { filter } from 'rxjs';
import { ZardAvatarComponent } from '@/shared/components/avatar';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDropdownImports } from '@/shared/components/dropdown';
import { ZardSidebarImports, ZardSidebarProviderComponent } from '@/shared/components/sidebar';
import { BrandLogoComponent } from '@/shared/ui/brand-logo.component';
import { NotificationBellComponent, NotificationsStore } from '@/features/notifications/ui';
import { ProfileStore, SignOutDialogComponent, ThemeToggleComponent } from '@/features/profile/ui';
import { AppUpdateBannerComponent } from '../app-update/app-update-banner.component';
import { LocalStoreBannerComponent } from '../local-store/local-store-banner.component';
import { DASHBOARD_NAV, MOBILE_NAV } from './nav-items';

/**
 * Shell de la app (TV1-015): barra lateral (cajón en móvil), cabecera con el título de la página
 * (D-22: sin breadcrumb), campana, tema y menú del Viajero, y barra inferior en móvil.
 * Accesibilidad: enlace «Saltar al contenido», `aria-current` y foco en el título tras cada navegación.
 */
@Component({
  selector: 'tr-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NgIcon,
    ZardAvatarComponent,
    ZardButtonComponent,
    ...ZardSidebarImports,
    ...ZardDropdownImports,
    NotificationBellComponent,
    SignOutDialogComponent,
    ThemeToggleComponent,
    BrandLogoComponent,
    AppUpdateBannerComponent,
    LocalStoreBannerComponent,
  ],
  viewProviders: [
    provideIcons({
      lucideHouse,
      lucidePlane,
      lucideWallet,
      lucideChartColumn,
      lucideBell,
      lucideUser,
      lucidePlus,
      lucideChevronDown,
      lucideLogOut,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
})
export default class ShellComponent implements OnInit {
  protected readonly nav = DASHBOARD_NAV;
  protected readonly mobileNav = MOBILE_NAV;
  protected readonly profile = inject(ProfileStore);
  protected readonly heading = signal('');

  private readonly router = inject(Router);
  protected readonly notifications = inject(NotificationsStore);
  private readonly sidebar = viewChild.required(ZardSidebarProviderComponent);
  private readonly headingEl = viewChild.required<ElementRef<HTMLElement>>('headingEl');
  private readonly mainEl = viewChild.required<ElementRef<HTMLElement>>('main');
  private navigations = 0;
  private lastPage: string | null = null;

  constructor() {
    this.updateHeading();
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.updateHeading();
        void this.notifications.refresh();
        // En móvil el menú es un cajón: se cierra al completar cada navegación.
        this.sidebar().sidebarService.setOpenMobile(false);
        // Tras navegar (no en la carga inicial), el foco va al título para lectores de pantalla.
        // Si solo cambió el outlet `modal` (abrir o cerrar M02), la página es la misma: el foco lo
        // lleva el diálogo y vuelve a quien lo abrió (O5).
        const page = this.primaryPage();
        const samePage = page === this.lastPage;
        this.lastPage = page;
        if (++this.navigations > 1 && !samePage) {
          queueMicrotask(() => this.headingEl().nativeElement.focus());
        }
      });
  }

  ngOnInit(): void {
    void this.notifications.refresh();
  }

  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.mainEl().nativeElement.focus();
  }

  /** URL de la página principal, sin outlets secundarios (el modal). */
  private primaryPage(): string {
    const tree = this.router.parseUrl(this.router.url);
    const primary = tree.root.children['primary'];
    return `${primary?.toString() ?? ''}?${new URLSearchParams(tree.queryParams).toString()}`;
  }

  private updateHeading(): void {
    let route: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let heading = '';
    while (route) {
      heading = (route.data['heading'] as string | undefined) ?? heading;
      route = route.firstChild;
    }
    this.heading.set(heading);
  }
}
