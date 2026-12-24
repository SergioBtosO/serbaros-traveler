import { AccountNavigator } from '../../application/account-ports';

/** Las que admite la API (`ReturnTo`, 07 §2). La portada no está: tras entrar no tiene sentido. */
const RETURNABLE =
  /^\/(?:viajes(?:\/[\w-]{1,64}(?:\/[a-z]{1,20}){0,2})?|invitacion|finanzas|estadisticas|notificaciones|perfil|respaldo)?$/;

export class BrowserAccountNavigator extends AccountNavigator {
  constructor(private readonly win: Window) {
    super();
  }

  returnTo(): string {
    const path = this.win.location.pathname;
    return path !== '/' && RETURNABLE.test(path) ? path : '/viajes';
  }

  enter(returnTo: string): void {
    this.win.location.assign(`/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  }

  leave(logoutUrl: string): void {
    this.win.location.assign(logoutUrl);
  }

  open(path: string): void {
    this.win.location.assign(path);
  }

  /** Al abrir la app o recargarla no hay página de origen; al volver del proveedor, sí. */
  cameBack(): boolean {
    const [entry] = this.win.performance.getEntriesByType(
      'navigation',
    ) as PerformanceNavigationTiming[];
    return this.win.document.referrer !== '' && entry?.type === 'navigate';
  }
}
