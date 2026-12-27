import { defineTexts } from '@/shared/i18n/define-texts';

/** Avisos de la app: versión nueva, otra pestaña y entorno. */
export const APP_NOTICE_TEXTS = defineTexts(
  {
    mustReload: 'La app se actualizó y necesita recargarse.',
    newVersion: 'Hay una versión nueva disponible.',
    closeNotice: 'Cerrar aviso de actualización',
    later: 'Más tarde',
    outdated:
      'Traveler se ha actualizado en otra pestaña. Recarga esta página para seguir guardando tus cambios.',
    blocked:
      'Hay otra pestaña de Traveler abierta con una versión anterior. Ciérrala o recárgala para terminar de actualizar.',
    environments: { development: 'desarrollo', staging: 'pruebas (staging)' },
    environment: (name: string) => `Entorno de ${name}: no es la versión de producción`,
  },
  {
    mustReload: 'The app was updated and needs to reload.',
    newVersion: 'A new version is available.',
    closeNotice: 'Close the update notice',
    later: 'Later',
    outdated:
      'Traveler was updated in another tab. Reload this page to carry on saving your changes.',
    blocked:
      'Another Traveler tab is open with an older version. Close or reload it to finish updating.',
    environments: { development: 'Development', staging: 'Staging' },
    environment: (name) => `${name} environment: this is not the production version`,
  },
);
