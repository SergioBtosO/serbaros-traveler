import { defineTexts } from '@/shared/i18n/define-texts';

export const SHELL_TEXTS = defineTexts(
  {
    skipToContent: 'Saltar al contenido',
    home: 'Traveler, ir al inicio',
    mainMenu: 'Menú principal',
    bottomMenu: 'Navegación inferior',
    offline: 'Sin conexión',
    offlineLocal: 'Sin conexión · Guardado local',
    newTrip: 'Nuevo viaje',
    traveler: 'Viajero',
    profileOf: (initial: string) => `Mi perfil: ${initial}`,
    menuOf: (initial: string, name: string) => `Menú del Viajero: ${initial} ${name}`,
    hello: (name: string) => `Hola, ${name}`,
    signIn: 'Entrar con tu cuenta',
    signOut: 'Cerrar sesión',
  },
  {
    skipToContent: 'Skip to content',
    home: 'Traveler, go to home',
    mainMenu: 'Main menu',
    bottomMenu: 'Bottom navigation',
    offline: 'Offline',
    offlineLocal: 'Offline · Saved locally',
    newTrip: 'New trip',
    traveler: 'Traveller',
    profileOf: (initial) => `My profile: ${initial}`,
    menuOf: (initial, name) => `Traveller menu: ${initial} ${name}`,
    hello: (name) => `Hello, ${name}`,
    signIn: 'Sign in to your account',
    signOut: 'Sign out',
  },
);
