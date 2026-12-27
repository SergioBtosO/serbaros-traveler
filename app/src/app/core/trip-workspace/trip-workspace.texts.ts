import { defineTexts } from '@/shared/i18n/define-texts';

export const TRIP_WORKSPACE_TEXTS = defineTexts(
  {
    backToTrips: 'Volver a Mis viajes',
    editTrip: 'Editar viaje',
    missing: 'Este viaje no existe',
    missingHint: 'Puede que se haya eliminado, o que ya no tengas acceso.',
    unreadable: 'Ahora no se puede abrir este viaje',
    unreadableHint: 'Está en tu cuenta. Comprueba la conexión y que tu sesión siga abierta.',
    phases: 'Fases del viaje',
    phasesShortcut: 'Acceso rápido a fases del viaje',
    plannerSections: 'Secciones del Planificador',
    readOnly: 'Solo lectura.',
    copy: 'Ves la copia guardada en este dispositivo',
    copyFrom: (date: string) => `Ves la copia guardada en este dispositivo el ${date}`,
    uploaded:
      'Este es el original de un viaje que subiste a tu cuenta. Entra en tu cuenta para cambiarlo, o duplícalo para seguir en este dispositivo.',
    offline: 'Sin conexión',
    offlineLocal: 'Sin conexión · Guardado localmente',
    noDates: 'Fechas por definir',
    members: (count: number, max: number) => `${count} / ${max} integrantes`,
    noMembers: (min: number, max: number) => `Sin integrantes (${min}–${max})`,
  },
  {
    backToTrips: 'Back to My trips',
    editTrip: 'Edit trip',
    missing: 'This trip does not exist',
    missingHint: 'It may have been deleted, or you may no longer have access.',
    unreadable: 'This trip cannot be opened right now',
    unreadableHint:
      'It is in your account. Check your connection and that you are still signed in.',
    phases: 'Trip phases',
    phasesShortcut: 'Quick access to trip phases',
    plannerSections: 'Planner sections',
    readOnly: 'Read only.',
    copy: 'You are viewing the copy saved on this device',
    copyFrom: (date) => `You are viewing the copy saved on this device on ${date}`,
    uploaded:
      'This is the original of a trip you uploaded to your account. Sign in to change it, or duplicate it to carry on from this device.',
    offline: 'Offline',
    offlineLocal: 'Offline · Saved locally',
    noDates: 'Dates to be decided',
    members: (count, max) => `${count} / ${max} members`,
    noMembers: (min, max) => `No members (${min}–${max})`,
  },
);
