import { Injectable, inject } from '@angular/core';
import { AccountCopy } from '@/shared/kernel/application/account-copy';
import { LocalDataEraser } from '@/shared/kernel/application/local-data-eraser';
import { TravelerDb } from './traveler-db';

/**
 * Adaptador de LocalDataEraser: vacía todas las tablas de TravelerDb en una transacción (D-26) y la copia
 * de los viajes de la cuenta (TV2-022). La sesión sigue abierta.
 */
@Injectable()
export class DexieLocalDataEraser extends LocalDataEraser {
  private readonly db = inject(TravelerDb);
  private readonly copy = inject(AccountCopy, { optional: true });

  async eraseAll(): Promise<void> {
    await this.db.transaction('rw', this.db.tables, async () => {
      for (const table of this.db.tables) await table.clear();
    });
    await this.copy?.clear();
  }
}
