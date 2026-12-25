import { AccountNavigator, SIGNED_OUT_PARAM } from '../../application/account-ports';

/** Las que admite la API (`ReturnTo`, 07 §2). La portada no está: tras entrar no tiene sentido. */
const RETURNABLE =
  /^\/(?:viajes(?:\/[\w-]{1,64}(?:\/[a-z]{1,20}){0,2})?|invitacion|finanzas|estadisticas|notificaciones|perfil|respaldo)?$/;

const SIGNED_OUT = 'salida';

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
    const url = new URL(logoutUrl);
    url.searchParams.set(SIGNED_OUT_PARAM, SIGNED_OUT);
    this.win.location.assign(url.href);
  }

  open(path: string): void {
    this.win.location.assign(path);
  }

  /** Con una marca propia: el navegador puede ocultar la página de origen, y de HTTPS a HTTP lo hace. */
  cameBack(): boolean {
    return new URLSearchParams(this.win.location.search).get(SIGNED_OUT_PARAM) === SIGNED_OUT;
  }
}
