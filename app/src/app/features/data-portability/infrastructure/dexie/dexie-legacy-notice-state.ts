import { Injectable, inject } from '@angular/core';
import { DataPortabilityDbTables } from '@/shared/infrastructure/db/data-portability-tables';
import { LegacyNoticeState } from '../../application/legacy-notice-state';

/** Clave de la tabla `meta` con la fecha en que se cerró el aviso (D-30). */
export const LEGACY_NOTICE_KEY = 'legacyNotice.dismissedAt';
/** Clave de la tabla `meta` con la fecha en que se descargó el volcado legacy (D-37). */
export const LEGACY_EXPORTED_KEY = 'legacyNotice.exportedAt';

/** Adaptador Dexie de `LegacyNoticeState` sobre la tabla `meta` (DR-13c). */
@Injectable()
export class DexieLegacyNoticeState extends LegacyNoticeState {
  private readonly tables = inject(DataPortabilityDbTables);

  async isDismissed(): Promise<boolean> {
    return (await this.tables.meta.get(LEGACY_NOTICE_KEY)) !== undefined;
  }

  async dismiss(at: string): Promise<void> {
    await this.tables.meta.put({ key: LEGACY_NOTICE_KEY, value: at, updatedAt: at });
  }

  async hasExported(): Promise<boolean> {
    return (await this.tables.meta.get(LEGACY_EXPORTED_KEY)) !== undefined;
  }

  async markExported(at: string): Promise<void> {
    await this.tables.meta.put({ key: LEGACY_EXPORTED_KEY, value: at, updatedAt: at });
  }
}
