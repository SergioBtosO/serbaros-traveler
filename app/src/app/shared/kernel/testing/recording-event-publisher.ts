import {
  DomainEventPublisher,
  type DomainEventHandler,
} from '../application/domain-event-publisher';
import type { DomainEvent } from '../domain/domain-event';

/** Doble de DomainEventPublisher: guarda lo publicado y lo entrega a los suscritos, como el real. */
export class RecordingEventPublisher extends DomainEventPublisher {
  readonly published: DomainEvent[] = [];
  private readonly handlers: { type: string; handler: DomainEventHandler<DomainEvent> }[] = [];

  async publish(event: DomainEvent): Promise<void> {
    this.published.push(event);
    for (const h of this.handlers.filter((x) => x.type === event.type)) await h.handler(event);
  }

  subscribe<E extends DomainEvent>(type: E['type'], handler: DomainEventHandler<E>): () => void {
    const entry = { type, handler: handler as DomainEventHandler<DomainEvent> };
    this.handlers.push(entry);
    return () => void this.handlers.splice(this.handlers.indexOf(entry), 1);
  }
}
