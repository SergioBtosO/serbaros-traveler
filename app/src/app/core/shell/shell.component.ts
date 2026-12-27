import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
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
  lucideArrowUp,
  lucideBell,
  lucideChartColumn,
  lucideChevronDown,
  lucideHouse,
  lucideLogIn,
  lucideLogOut,
  lucidePlane,
  lucidePlus,
  lucideSettings,
  lucideUser,
  lucideWallet,
} from '@ng-icons/lucide';
import { filter } from 'rxjs';
import { ZardAvatarComponent } from '@/shared/components/avatar';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDropdownImports } from '@/shared/components/dropdown';
import { BrandLogoComponent } from '@/shared/ui/brand-logo.component';
import { SerbarosLogoComponent } from '@/shared/ui/serbaros-logo.component';
import { NotificationBellComponent, NotificationsStore } from '@/features/notifications/ui';
import {
  AccountBannerComponent,
  AccountStore,
  LanguageSuggestionComponent,
  OtherCopyDialogComponent,
  ProfileStore,
  SignOutDialogComponent,
  ThemeToggleComponent,
} from '@/features/profile/ui';
import { AppUpdateBannerComponent } from '../app-update/app-update-banner.component';
import { LocalStoreBannerComponent } from '../local-store/local-store-banner.component';
import { ConnectivityService } from './connectivity.service';
import { ContextualActionService } from '@/shared/ui/contextual-action.service';
import { DASHBOARD_NAV, MOBILE_NAV } from './nav-items';
import { COMMON_TEXTS } from '@/shared/i18n/common.texts';
import { PAGE_TEXTS } from '@/shared/i18n/page.texts';
import { SHELL_TEXTS } from './shell.texts';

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
    ...ZardDropdownImports,
    NotificationBellComponent,
    SignOutDialogComponent,
    OtherCopyDialogComponent,
    ThemeToggleComponent,
    SerbarosLogoComponent,
    BrandLogoComponent,
    AppUpdateBannerComponent,
    LocalStoreBannerComponent,
    AccountBannerComponent,
    LanguageSuggestionComponent,
  ],
  viewProviders: [
    provideIcons({
      lucideArrowUp,
      lucideHouse,
      lucidePlane,
      lucideWallet,
      lucideChartColumn,
      lucideBell,
      lucideUser,
      lucidePlus,
      lucideSettings,
      lucideChevronDown,
      lucideLogIn,
      lucideLogOut,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
})
export default class ShellComponent implements OnInit {
  protected readonly t = SHELL_TEXTS();
  protected readonly common = COMMON_TEXTS();
  protected readonly pages = PAGE_TEXTS();
  protected readonly nav = DASHBOARD_NAV;
  protected readonly mobileNav = MOBILE_NAV;
  protected readonly profile = inject(ProfileStore);
  protected readonly account = inject(AccountStore);
  protected readonly heading = signal('');
  protected readonly inTripWorkspace = signal(false);
  protected readonly headerHidden = signal(false);
  protected readonly isScrolled = signal(false);
  /** «Volver arriba»: solo tras 300 px de scroll y nunca encima del final de la lista. */
  private readonly pastFold = signal(false);
  private readonly nearBottom = signal(false);

  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  protected readonly notifications = inject(NotificationsStore);
  protected readonly contextualAction = inject(ContextualActionService);
  /**
   * «Volver arriba» flotante. Sobra en vistas sin scroll que ponen sus botones en el dock (pestaña
   * «Mapa»), y dentro de un viaje: allí el ↑ va en la cabecera fija para no tapar el carril de paradas.
   */
  protected readonly showBackToTop = computed(
    () =>
      this.pastFold() &&
      !this.nearBottom() &&
      !this.inTripWorkspace() &&
      !this.contextualAction.dockToggles(),
  );
  protected readonly connectivity = inject(ConnectivityService);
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
        this.headerHidden.set(false);
        this.updateHeading();
        void this.notifications.refresh();
        // Tras navegar (no en la carga inicial), el foco va al título para lectores de pantalla.
        // Si solo cambió el outlet `modal` (abrir o cerrar M02), la página es la misma: el foco lo
        // lleva el diálogo y vuelve a quien lo abrió (O5).
        const page = this.primaryPage();
        const samePage = page === this.lastPage;
        this.lastPage = page;
        if (++this.navigations > 1 && !samePage) {
          this.isScrolled.set(false);
          this.pastFold.set(false);
          queueMicrotask(() => this.headingEl().nativeElement.focus());
        }
      });

    const win = this.document.defaultView;
    if (win) {
      let lastY = win.scrollY;
      const onScroll = () => {
        const y = win.scrollY;
        this.isScrolled.set(y > 24);
        this.pastFold.set(y > 300);
        const root = this.document.documentElement;
        this.nearBottom.set(root.scrollHeight - y - win.innerHeight < 80);
        if (win.innerWidth >= 1024) {
          if (this.headerHidden()) this.headerHidden.set(false);
          return;
        }
        const delta = y - lastY;
        if (y <= 16) {
          this.headerHidden.set(false);
        } else if (y > 48 && delta > 6) {
          this.headerHidden.set(true);
        } else if (delta < -6) {
          this.headerHidden.set(false);
        }
        lastY = y;
      };
      win.addEventListener('scroll', onScroll, { passive: true });
      const onKeydown = (event: KeyboardEvent) => {
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key.toLowerCase() !== 'n') return;
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target?.isContentEditable
        ) {
          return;
        }
        if (this.document.querySelector('[role="dialog"]')) return;
        if (this.contextualAction.trigger()) {
          event.preventDefault();
        }
      };
      win.addEventListener('keydown', onKeydown);
      const destroyRef = inject(DestroyRef);
      destroyRef.onDestroy(() => {
        win.removeEventListener('scroll', onScroll);
        win.removeEventListener('keydown', onKeydown);
      });
    }
  }

  ngOnInit(): void {
    void this.notifications.refresh();
  }

  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.mainEl().nativeElement.focus();
  }

  protected scrollToTop(): void {
    const win = this.document.defaultView;
    if (win) {
      const reduced = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      win.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    }
    this.mainEl().nativeElement.focus({ preventScroll: true });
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
    let inTrip = false;
    while (route) {
      heading = (route.data['heading'] as string | undefined) ?? heading;
      if (route.paramMap.has('tripId')) inTrip = true;
      route = route.firstChild;
    }
    this.heading.set(heading);
    this.inTripWorkspace.set(inTrip);
  }
}
