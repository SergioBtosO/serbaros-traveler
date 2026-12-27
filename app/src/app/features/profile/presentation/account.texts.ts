import { defineTexts } from '@/shared/i18n/define-texts';

export const ACCOUNT_TEXTS = defineTexts(
  {
    hide: 'Ocultar',
    actions: {
      enter: 'Entrar',
      retry: 'Reintentar',
      refresh: 'Actualizar',
      finishLeaving: 'Terminar de salir',
    },
    notices: {
      offline:
        'Sin conexión con tu cuenta. Los viajes de este dispositivo siguen funcionando; para cambiar los de tu cuenta hace falta conexión.',
      unavailable:
        'Tu cuenta no responde ahora. Los viajes de este dispositivo siguen funcionando.',
      'copy-blocked':
        'Llevas más de 30 días sin conexión con tu cuenta. Por seguridad, sus viajes no se pueden ver hasta que vuelvas a conectarte.',
      'back-online':
        'Tu cuenta vuelve a responder. Actualiza para ver lo último y poder hacer cambios.',
      'session-expired': 'Tu sesión ha caducado. Entra otra vez para ver los viajes de tu cuenta.',
      'session-revoked':
        'Tu sesión se cerró desde otro sitio. Entra otra vez para ver los viajes de tu cuenta.',
      'sign-out-pending':
        'Has salido en este dispositivo, pero falta cerrar la sesión en el servidor. Se intentará otra vez al abrir la app con conexión.',
      'provider-open':
        'Has salido de Traveler, pero la pantalla de acceso puede recordarte en este navegador. En un equipo compartido, termina de salir.',
      'login-failed': 'No se pudo entrar en tu cuenta. Inténtalo otra vez.',
      'login-expired': 'La pantalla de acceso estuvo abierta demasiado tiempo. Inténtalo otra vez.',
      'provider-unavailable': 'El servicio de acceso no responde ahora. Inténtalo más tarde.',
    },
    /** Mientras se lee de la copia (TV2-022). */
    copyNotices: {
      offline:
        'Sin conexión. Los viajes de tu cuenta se ven como estaban la última vez y no se pueden cambiar. Si falta alguno, aún no se había guardado aquí. Los de este dispositivo siguen funcionando.',
      unavailable:
        'Tu cuenta no responde ahora. Sus viajes se ven como estaban la última vez y no se pueden cambiar. Si falta alguno, aún no se había guardado aquí. Los de este dispositivo siguen funcionando.',
    },
    otherCopy: {
      ask: {
        title: 'Queda una copia de otra cuenta en este navegador',
        text: 'Es una copia para ver sus viajes sin conexión. Esos viajes siguen guardados en su cuenta, aunque borres la copia.',
      },
      kept: {
        title: 'La copia se conserva',
        text: 'La copia no se mostrará en tu cuenta. Se borrará al abrir Traveler cuando pasen 30 días desde la última conexión de esa cuenta.',
      },
      failed: {
        title: 'No se pudo borrar la copia',
        text: 'Sigue en este navegador, pero no se mostrará en tu cuenta. Volveremos a preguntarte la próxima vez que abras Traveler.',
      },
      keep: 'Conservarla',
      erase: 'Borrar la copia',
      done: 'Entendido',
    },
    signOut: {
      title: '¿Cerrar sesión?',
      confirm: 'Cerrar sesión',
      withAccount:
        'Los viajes de tu cuenta siguen en ella y los verás al volver a entrar. Los que guardaste solo en este dispositivo se quedan aquí.',
      local:
        'Tus viajes se quedan guardados en este dispositivo. Para volver a entrar solo tendrás que escribir tu nombre.',
    },
  },
  {
    hide: 'Hide',
    actions: {
      enter: 'Sign in',
      retry: 'Try again',
      refresh: 'Refresh',
      finishLeaving: 'Finish signing out',
    },
    notices: {
      offline:
        'No connection to your account. Trips on this device still work; to change the ones in your account you need a connection.',
      unavailable: 'Your account is not responding right now. Trips on this device still work.',
      'copy-blocked':
        'You have not connected to your account for more than 30 days. For security, its trips cannot be viewed until you connect again.',
      'back-online':
        'Your account is responding again. Refresh to see the latest and be able to make changes.',
      'session-expired':
        'Your session has expired. Sign in again to see the trips in your account.',
      'session-revoked':
        'Your session was closed from somewhere else. Sign in again to see the trips in your account.',
      'sign-out-pending':
        'You have signed out on this device, but the session still has to be closed on the server. It will be tried again when you open the app with a connection.',
      'provider-open':
        'You have signed out of Traveler, but the sign-in page may remember you in this browser. On a shared computer, finish signing out.',
      'login-failed': 'You could not be signed in. Try again.',
      'login-expired': 'The sign-in page was open for too long. Try again.',
      'provider-unavailable': 'The sign-in service is not responding right now. Try again later.',
    },
    copyNotices: {
      offline:
        'Offline. The trips in your account are shown as they were last time and cannot be changed. If one is missing, it had not been saved here yet. Trips on this device still work.',
      unavailable:
        'Your account is not responding right now. Its trips are shown as they were last time and cannot be changed. If one is missing, it had not been saved here yet. Trips on this device still work.',
    },
    otherCopy: {
      ask: {
        title: 'There is a copy from another account in this browser',
        text: 'It is a copy for viewing its trips offline. Those trips are still saved in that account, even if you delete the copy.',
      },
      kept: {
        title: 'The copy is kept',
        text: 'The copy will not be shown in your account. It will be deleted when Traveler is opened 30 days after that account last connected.',
      },
      failed: {
        title: 'The copy could not be deleted',
        text: 'It is still in this browser, but it will not be shown in your account. We will ask you again next time you open Traveler.',
      },
      keep: 'Keep it',
      erase: 'Delete the copy',
      done: 'Got it',
    },
    signOut: {
      title: 'Sign out?',
      confirm: 'Sign out',
      withAccount:
        'The trips in your account stay there and you will see them when you sign in again. The ones you saved only on this device stay here.',
      local:
        'Your trips stay saved on this device. To come back in, you only need to type your name.',
    },
  },
);
