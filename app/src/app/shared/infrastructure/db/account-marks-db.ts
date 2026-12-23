import Dexie, { type DexieOptions, type Table } from 'dexie';
import type { AccountMarksRecord, AccountMarksTables } from './profile-tables';

/**
 * Qué recuerda el dispositivo de la cuenta (TV2-020). Va en una base aparte: la de los viajes locales no
 * cambia de esquema por tener cuenta, y «Borrar todos los datos» no toca la sesión. No guarda nombre,
 * correo ni tokens.
 */
export class AccountMarksDb extends Dexie implements AccountMarksTables {
  readonly marks!: Table<AccountMarksRecord, 'current'>;

  constructor(name = 'serbaros-traveler-account', options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({ marks: 'key' });
  }
}
