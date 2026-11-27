import { LEGACY_ERASABLE_KEYS, LegacyStorageEraser } from '../../application/legacy-storage-eraser';
import type { LegacyKey } from '../../application/legacy-storage-reader';
import { defaultLocalStorage } from './browser-legacy-storage-reader';

/**
 * Adaptador de `LegacyStorageEraser` sobre `localStorage` (DR-13: única carpeta, junto al tema,
 * donde se permite). Borra únicamente `serbaros_tracker_multitrip_v4`, `geotracker_saved_map_v3` y
 * `geotracker_saved_map_v2`; nunca llama a `clear()` ni toca el tema ni el perfil (D-37).
 */
export class BrowserLegacyStorageEraser extends LegacyStorageEraser {
  constructor(
    private readonly storage: Pick<
      Storage,
      'getItem' | 'removeItem'
    > | null = defaultLocalStorage(),
  ) {
    super();
  }

  async eraseTripKeys(): Promise<readonly LegacyKey[]> {
    if (!this.storage) return [];
    const removed: LegacyKey[] = [];
    for (const key of LEGACY_ERASABLE_KEYS) {
      if (this.storage.getItem(key) !== null) removed.push(key);
      this.storage.removeItem(key);
    }
    return removed;
  }
}
