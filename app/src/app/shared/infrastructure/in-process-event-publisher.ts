import { Injectable } from '@angular/core';
import {
  DomainEventPublisher,
  type DomainEventHandler,
} from '../kernel/application/domain-event-publisher';
import type { DomainEvent } from '../kernel/domain/domain-event';

/**
 * Adaptador V1 de DomainEventPublisher (ADR-020): una lista de manejadores por tipo en memoria.
 * `publish` los espera en serie y deja pasar el primer error, para que la transacción del emisor se
 * deshaga. Se provee en la raíz: una sola instancia para todos los inyectores.
 */
@Injectable()
export class InProcessEventPublisher extends DomainEventPublisher {
  private readonly handlers = new Map<string, DomainEventHandler<DomainEvent>[]>();

  async publish(event: DomainEvent): Promise<void> {
    for (const handler of [...(this.handlers.get(event.type) ?? [])]) await handler(event);
  }

  subscribe<E extends DomainEvent>(type: E['type'], handler: DomainEventHandler<E>): () => void {
    const list = this.handlers.get(type) ?? [];
    const entry = handler as DomainEventHandler<DomainEvent>;
    this.handlers.set(type, [...list, entry]);
    return () => {
      this.handlers.set(
        type,
        (this.handlers.get(type) ?? []).filter((h) => h !== entry),
      );
    };
  }
}
