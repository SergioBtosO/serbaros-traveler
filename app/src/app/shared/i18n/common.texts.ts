import { defineTexts } from './define-texts';

/** Palabras y formatos que se repiten en toda la app. */
export const COMMON_TEXTS = defineTexts(
  {
    cancel: 'Cancelar',
    close: 'Cerrar',
    notNow: 'Ahora no',
    retry: 'Reintentar',
    reload: 'Recargar',
    reloading: 'Recargando…',
    backToTop: 'Volver arriba',
    enterOrCreateAccount: 'Entrar o crear una cuenta',
    goToMyTrips: 'Ir a mis viajes',
    /** Patrones de `DatePipe`. */
    dates: { dayMonthTime: "d 'de' MMMM, HH:mm" },
  },
  {
    cancel: 'Cancel',
    close: 'Close',
    notNow: 'Not now',
    retry: 'Try again',
    reload: 'Reload',
    reloading: 'Reloading…',
    backToTop: 'Back to top',
    enterOrCreateAccount: 'Sign in or create an account',
    goToMyTrips: 'Go to my trips',
    dates: { dayMonthTime: 'd MMMM, HH:mm' },
  },
);
