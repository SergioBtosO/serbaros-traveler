import { DestroyRef, Injector, inject } from '@angular/core';
import { AGENDA_ROUTE_CHANGED, type AgendaRouteChanged } from '@/features/planning/public-api';
import { DomainEventPublisher } from '@/shared/kernel/application/domain-event-publisher';
import { InvalidateRouteApproval } from '../../application/invalidate-route-approval.use-case';

/**
 * Suscribe bookings a `AgendaRouteChanged` de planning (ADR-020, D-43). Se ejecuta desde
 * `provideEnvironmentInitializer` en `bookings.providers.ts` y se da de baja al destruir el inyector,
 * para no duplicar suscripciones si el shell se vuelve a crear (tests). `InvalidateRouteApproval` se
 * resuelve al llegar el primer evento, no al arrancar el shell: así no se construyen los repositorios
 * de Reservas hasta que hacen falta.
 */
export function subscribeBookingsToAgendaRouteChanged(): void {
  const events = inject(DomainEventPublisher);
  const injector = inject(Injector);
  const off = events.subscribe<AgendaRouteChanged>(AGENDA_ROUTE_CHANGED, (event) =>
    injector.get(InvalidateRouteApproval).execute({ tripId: event.tripId, routeId: event.routeId }),
  );
  inject(DestroyRef).onDestroy(off);
}
