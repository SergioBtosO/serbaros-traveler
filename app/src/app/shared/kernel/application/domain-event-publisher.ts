import type { DomainEvent } from '../domain/domain-event';

/** Manejador de un evento. Corre dentro de la transacción de quien publica: sin IO externo (ADR-020). */
export type DomainEventHandler<E extends DomainEvent> = (event: E) => Promise<void>;

/**
 * Puerto de eventos de dominio in-process y síncronos (ADR-020, hexagonal §5). Quien publica lo hace
 * dentro de su `TransactionRunner.run`; si un manejador lanza, la transacción se deshace entera.
 * Los consumidores se suscriben en su `*.providers.ts` (`provideEnvironmentInitializer`).
 * Adaptador V1: `InProcessEventPublisher`. V2.x: outbox.
 */
export abstract class DomainEventPublisher {
  /** Entrega el evento a sus manejadores, uno tras otro y en orden de suscripción. */
  abstract publish(event: DomainEvent): Promise<void>;
  /** Suscribe un manejador a un tipo de evento. Devuelve la función que lo da de baja. */
  abstract subscribe<E extends DomainEvent>(
    type: E['type'],
    handler: DomainEventHandler<E>,
  ): () => void;
}
