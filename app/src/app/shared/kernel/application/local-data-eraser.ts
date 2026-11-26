/**
 * Puerto de salida: «Borrar todos los datos» (D-26, m11). Borra **todo** lo que la app guarda en
 * IndexedDB (perfil, viajes, planes, respaldos locales, migraciones, payloads pendientes y estado
 * local) en una sola transacción. **No** toca `localStorage`: las claves legacy y el tema se quedan
 * (D-26). Adaptador V1: DexieLocalDataEraser.
 */
export abstract class LocalDataEraser {
  abstract eraseAll(): Promise<void>;
}
