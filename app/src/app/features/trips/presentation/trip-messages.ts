import type { DomainError } from '@/shared/kernel/domain/domain-error';

/** Traduce los códigos de error de trips a textos para el Viajero (hexagonal-architecture §11). */
export function tripErrorMessage(error: DomainError): string {
  switch (error.code) {
    case 'TRIP_TITLE_REQUIRED':
      return 'Escribe un título para el viaje.';
    case 'TRIP_END_BEFORE_START':
      return 'La fecha de regreso no puede ser anterior al inicio';
    case 'TRIP_MEMBERS_MIN_INVALID':
      return 'El mínimo de integrantes debe ser al menos 1.';
    case 'TRIP_MEMBERS_MAX_BELOW_MIN':
      return 'El máximo de integrantes no puede ser menor que el mínimo.';
    case 'TRIP_MEMBERS_MAX_TOO_HIGH':
    case 'TRIP_MEMBERS_LIMIT':
      return 'Un viaje admite 99 integrantes como máximo.';
    case 'TRIP_BUDGET_GOAL_NEGATIVE':
    case 'MONEY_NOT_FINITE':
    case 'MONEY_NOT_INTEGER':
      return 'Escribe un importe válido para el presupuesto estimado.';
    case 'TRIP_NOT_FOUND':
      return 'Este viaje ya no existe en el dispositivo.';
    case 'TRIP_CHANGED_ELSEWHERE':
      return 'El viaje cambió en otra pestaña mientras lo editabas. Ciérralo y vuelve a abrirlo para ver los últimos cambios.';
    case 'TRIPS_UNAVAILABLE':
      return 'Este navegador no deja leer los datos del dispositivo (por ejemplo, en modo privado). Prueba en una ventana normal.';
    case 'TRIP_NOT_PERSISTED':
      return 'No se pudo guardar en este dispositivo. Revisa el espacio disponible o el modo privado del navegador.';
    default:
      return 'No se pudo completar la acción.';
  }
}
