import { Injectable, inject } from '@angular/core';
import { LocalDataEraser } from '@/shared/kernel/application/local-data-eraser';
import { TravelerDb } from './traveler-db';

/** Adaptador de LocalDataEraser: vacía todas las tablas de TravelerDb en una transacción (D-26). */
@Injectable()
export class DexieLocalDataEraser extends LocalDataEraser {
  private readonly db = inject(TravelerDb);

  async eraseAll(): Promise<void> {
    await this.db.transaction('rw', this.db.tables, async () => {
      for (const table of this.db.tables) await table.clear();
    });
  }
}
