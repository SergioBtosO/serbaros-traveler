import type { DomainError } from '@/shared/kernel/domain/domain-error';

/** Traduce los códigos de error de planning a textos para el Viajero (hexagonal-architecture §11). */
export function planErrorMessage(error: DomainError): string {
  switch (error.code) {
    case 'TRIP_NOT_FOUND':
      return 'Este viaje ya no existe en el dispositivo.';
    case 'PLAN_CHANGED_ELSEWHERE':
      return 'El plan cambió en otra pestaña. Recarga la página para ver los últimos cambios.';
    case 'PLAN_UNAVAILABLE':
      return 'Este navegador no deja leer los datos del dispositivo (por ejemplo, en modo privado). Prueba en una ventana normal.';
    case 'PLAN_NOT_PERSISTED':
      return 'No se pudo guardar en este dispositivo. Revisa el espacio disponible o el modo privado del navegador.';
    default:
      return 'No se pudo completar la acción.';
  }
}
