/**
 * Qué le pasa al almacén local cuando otra pestaña abre una versión distinta de Traveler (O4):
 * - `outdated`: otra pestaña abrió una versión más nueva del esquema. Esta pestaña cerró su conexión
 *   para no bloquearla y no puede seguir guardando hasta que se recargue.
 * - `blocked`: esta pestaña quiere actualizar el esquema, pero otra con la versión anterior sigue abierta.
 */
export type LocalStoreEvent = 'outdated' | 'blocked';

/** Puerto de salida: avisos de ciclo de vida del almacén local. Adaptador V1: DexieLocalStoreStatus. */
export abstract class LocalStoreStatus {
  /** Devuelve la función para darse de baja. */
  abstract subscribe(listener: (event: LocalStoreEvent) => void): () => void;
}
