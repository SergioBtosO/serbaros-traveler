import { accountErrorMessage } from '@/shared/kernel/application/account-trips';
import type { DomainError } from '@/shared/kernel/domain/domain-error';

/** Traduce los códigos de error de planning a textos para el Viajero (hexagonal-architecture §11). */
export function planErrorMessage(error: DomainError): string {
  switch (error.code) {
    case 'TRIP_NOT_FOUND':
      return 'Este viaje ya no existe.';
    case 'PLAN_CHANGED_ELSEWHERE':
      return 'El plan cambió en otra pestaña o dispositivo. Recarga la página para ver los últimos cambios.';
    case 'PLAN_UNAVAILABLE':
      return 'Este navegador no deja leer los datos del dispositivo (por ejemplo, en modo privado). Prueba en una ventana normal.';
    case 'PLAN_NOT_PERSISTED':
      return 'No se pudo guardar en este dispositivo. Revisa el espacio disponible o el modo privado del navegador.';
    case 'STOP_NOT_FOUND':
      return 'Esa parada ya no está en la ruta. Recarga la página para ver los últimos cambios.';
    case 'STOP_NIGHTS_INVALID':
      return 'Las noches deben ser un número entero, 0 o más.';
    case 'STOP_NAME_REQUIRED':
    case 'GEO_LAT_OUT_OF_RANGE':
    case 'GEO_LON_OUT_OF_RANGE':
      return 'Ese lugar no tiene un nombre o unas coordenadas válidas.';
    case 'ORIGIN_DUPLICATED':
      return 'Esa ciudad ya es un origen del viaje.';
    case 'ORIGIN_NAME_REQUIRED':
      return 'El origen necesita un nombre.';
    case 'ORIGIN_NOT_FOUND':
      return 'Ese origen ya no está en el viaje. Recarga la página para ver los últimos cambios.';
    case 'MEMBER_NOT_FOUND':
      return 'Algún integrante ya no está en el viaje. Recarga la página para ver los últimos cambios.';
    default:
      return accountErrorMessage(error) ?? 'No se pudo completar la acción.';
  }
}
