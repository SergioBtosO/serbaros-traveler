import {
  LEGACY_KEY_ORDER,
  LegacyStorageReader,
  type LegacyKey,
  type LegacyStorageSnapshot,
} from '../../application/legacy-storage-reader';

/**
 * Adaptador de `LegacyStorageReader` sobre `localStorage` (DR-13: única carpeta, junto al tema,
 * donde se permite). **Solo** llama a `getItem`: no escribe ni borra ninguna clave (ADR-005, D-26).
 * Si el almacenamiento está bloqueado, cada clave se lee como ausente.
 */
export class BrowserLegacyStorageReader extends LegacyStorageReader {
  constructor(private readonly storage: Pick<Storage, 'getItem'> | null = defaultStorage()) {
    super();
  }

  async read(): Promise<LegacyStorageSnapshot> {
    const entries = LEGACY_KEY_ORDER.map((key): [LegacyKey, string | null] => {
      try {
        return [key, this.storage?.getItem(key) ?? null];
      } catch {
        return [key, null];
      }
    });
    return Object.fromEntries(entries) as LegacyStorageSnapshot;
  }
}

function defaultStorage(): Pick<Storage, 'getItem'> | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
