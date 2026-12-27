import { defineTexts } from '@/shared/i18n/define-texts';

export const PROFILE_TEXTS = defineTexts(
  {
    since: (date: string) => `Viajero desde ${date}`,
    yourDetails: 'Tus datos',
    name: 'Nombre',
    save: 'Guardar',
    nameSaved: 'Nombre actualizado',
    nameHintAccount: 'Se guarda en tu cuenta y en este dispositivo.',
    nameHintDevice: 'Tu nombre se guarda solo en este dispositivo.',
    appearance: 'Apariencia',
    backup: 'Respaldo y datos',
    backupLink: 'Exportar, importar o borrar datos',
    backupHint: 'Descarga un respaldo, carga uno o borra los datos de este navegador.',
    session: 'Sesión',
    signedIn: 'Has entrado con tu cuenta',
    accountHint:
      'Con una cuenta puedes guardar viajes nuevos en ella y verlos donde entres. Los de este dispositivo no se suben ni cambian.',
    signOut: 'Cerrar sesión',
    signOutHint: 'Los viajes guardados en este dispositivo se quedan aquí.',
    about: 'Acerca de',
    version: (version: string) => `Traveler by Serbaros · Versión ${version}`,
    pwaActive: 'PWA activa',
    devMode: 'Modo desarrollo (sin Service Worker)',
    build: (hash: string) => `Compilación ${hash}`,
    checking: 'Comprobando…',
    checkUpdate: 'Buscar actualización',
    updateFound: 'Nueva versión detectada. Usa el aviso inferior para recargar.',
    upToDate: 'Ya tienes la versión más reciente.',
    privacyAccount:
      'Los viajes de este dispositivo se quedan en él. Solo se envía a tu cuenta lo que guardas en ella, y sin telemetría.',
    privacyLocal:
      'Aplicación local-first: tus datos, mapas y respaldos se guardan en este dispositivo sin telemetría ni envío pasivo de información.',
    errors: {
      TRAVELER_NAME_REQUIRED: 'Escribe tu nombre para empezar.',
      TRAVELER_NAME_TOO_LONG: 'El nombre admite 60 caracteres como máximo.',
      TRAVELER_ALREADY_STARTED: 'Ya hay un Viajero en este dispositivo.',
      TRAVELER_NOT_STARTED: 'No hay ningún Viajero en este dispositivo.',
      PROFILE_UNAVAILABLE:
        'Este navegador no deja guardar datos en el dispositivo (por ejemplo, en modo privado). Prueba en una ventana normal.',
      PROFILE_NOT_PERSISTED:
        'No se pudo guardar en este dispositivo. Revisa el espacio disponible o el modo privado del navegador.',
      TRIP_CHANGED_ELSEWHERE:
        'Uno de tus viajes cambió en otra pestaña mientras se guardaba tu nombre. Vuelve a intentarlo.',
      PROFILE_CHANGED_ELSEWHERE: 'Tu nombre cambió en otro dispositivo. Vuelve a intentarlo.',
    },
  },
  {
    since: (date) => `Traveller since ${date}`,
    yourDetails: 'Your details',
    name: 'Name',
    save: 'Save',
    nameSaved: 'Name updated',
    nameHintAccount: 'It is saved in your account and on this device.',
    nameHintDevice: 'Your name is saved only on this device.',
    appearance: 'Appearance',
    backup: 'Backup and data',
    backupLink: 'Export, import or delete data',
    backupHint: 'Download a backup, load one or delete the data in this browser.',
    session: 'Session',
    signedIn: 'You are signed in to your account',
    accountHint:
      'With an account you can save new trips in it and see them wherever you sign in. The ones on this device are not uploaded or changed.',
    signOut: 'Sign out',
    signOutHint: 'Trips saved on this device stay here.',
    about: 'About',
    version: (version) => `Traveler by Serbaros · Version ${version}`,
    pwaActive: 'PWA active',
    devMode: 'Development mode (no Service Worker)',
    build: (hash) => `Build ${hash}`,
    checking: 'Checking…',
    checkUpdate: 'Check for updates',
    updateFound: 'New version found. Use the notice below to reload.',
    upToDate: 'You already have the latest version.',
    privacyAccount:
      'Trips on this device stay on it. Only what you save in your account is sent to it, with no telemetry.',
    privacyLocal:
      'Local-first app: your data, maps and backups are saved on this device, with no telemetry and nothing sent in the background.',
    errors: {
      TRAVELER_NAME_REQUIRED: 'Type your name to get started.',
      TRAVELER_NAME_TOO_LONG: 'The name can have up to 60 characters.',
      TRAVELER_ALREADY_STARTED: 'There is already a traveller on this device.',
      TRAVELER_NOT_STARTED: 'There is no traveller on this device.',
      PROFILE_UNAVAILABLE:
        'This browser does not allow data to be saved on the device (for example, in private mode). Try a normal window.',
      PROFILE_NOT_PERSISTED:
        'It could not be saved on this device. Check the available space or the browser’s private mode.',
      TRIP_CHANGED_ELSEWHERE:
        'One of your trips changed in another tab while your name was being saved. Try again.',
      PROFILE_CHANGED_ELSEWHERE: 'Your name changed on another device. Try again.',
    },
  },
);
