/**
 * Evento de dominio in-process (ADR-020). Solo existen los que justifica `domain-model.md` §5: en V1,
 * `AgendaRouteChanged` (planning). `type` es el discriminante con el que se suscriben los consumidores.
 */
export interface DomainEvent {
  readonly type: string;
}
