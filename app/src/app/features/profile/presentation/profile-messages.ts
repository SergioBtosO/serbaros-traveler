import { accountErrorMessage } from '@/shared/kernel/application/account-trips';
import type { DomainError } from '@/shared/kernel/domain/domain-error';

/** Traduce los códigos de error de profile a textos para el Viajero (hexagonal-architecture §11). */
export function profileErrorMessage(error: DomainError): string {
  switch (error.code) {
    case 'TRAVELER_NAME_REQUIRED':
      return 'Escribe tu nombre para empezar.';
    case 'TRAVELER_NAME_TOO_LONG':
      return 'El nombre admite 60 caracteres como máximo.';
    case 'TRAVELER_ALREADY_STARTED':
      return 'Ya hay un Viajero en este dispositivo.';
    case 'TRAVELER_NOT_STARTED':
      return 'No hay ningún Viajero en este dispositivo.';
    case 'PROFILE_UNAVAILABLE':
      return 'Este navegador no deja guardar datos en el dispositivo (por ejemplo, en modo privado). Prueba en una ventana normal.';
    case 'PROFILE_NOT_PERSISTED':
      return 'No se pudo guardar en este dispositivo. Revisa el espacio disponible o el modo privado del navegador.';
    case 'TRIP_CHANGED_ELSEWHERE':
      return 'Uno de tus viajes cambió en otra pestaña mientras se guardaba tu nombre. Vuelve a intentarlo.';
    case 'PROFILE_CHANGED_ELSEWHERE':
      return 'Tu nombre cambió en otro dispositivo. Vuelve a intentarlo.';
    default:
      return accountErrorMessage(error) ?? 'No se pudo completar la acción.';
  }
}
