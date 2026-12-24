import { accountErrorMessage } from '@/shared/kernel/application/account-trips';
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
      return 'Este viaje ya no existe.';
    case 'TRIP_CHANGED_ELSEWHERE':
      return 'El viaje cambió en otra pestaña o dispositivo mientras lo editabas. Ciérralo y vuelve a abrirlo para ver los últimos cambios.';
    case 'TRIPS_UNAVAILABLE':
      return 'Este navegador no deja leer los datos del dispositivo (por ejemplo, en modo privado). Prueba en una ventana normal.';
    case 'TRIP_NOT_PERSISTED':
      return 'No se pudo guardar en este dispositivo. Revisa el espacio disponible o el modo privado del navegador.';
    case 'MEMBER_NAME_REQUIRED':
      return 'Escribe el nombre del integrante.';
    case 'MEMBER_FIELD_REQUIRED':
      return 'Faltan datos que este viaje pide como obligatorios.';
    case 'MEMBER_NOT_FOUND':
      return 'Ese integrante ya no está en el viaje. Recarga la página para ver los últimos cambios.';
    case 'MEMBER_INACTIVE':
      return 'El integrante está de baja: reactívalo antes de cambiar su estado.';
    case 'MEMBER_HAS_REFERENCES':
      return 'Tiene reservas, pagos o aportes: no se puede borrar. Puedes darlo de baja y conservar su historial.';
    case 'GROUP_INCOMPLETE':
      return 'Escribe un nombre y elige al menos una persona.';
    case 'GROUP_MEMBER_NOT_FOUND':
    case 'GROUP_NOT_FOUND':
      return 'El grupo o alguna de sus personas ya no está en el viaje. Recarga la página.';
    default:
      return accountErrorMessage(error) ?? 'No se pudo completar la acción.';
  }
}
