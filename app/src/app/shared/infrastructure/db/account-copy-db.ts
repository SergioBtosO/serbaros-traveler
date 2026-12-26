import Dexie, { type DexieOptions, type Table } from 'dexie';

export interface CopyAccountRecord {
  readonly accountId: string;
  /** Última respuesta del servidor (ms). */
  readonly lastContactAt: number;
  /** Otra cuenta que eligió conservar esta copia (`D-153`). Se olvida cuando su dueña vuelve a entrar. */
  readonly keptBy?: string;
}

export interface CopyPartRecord {
  readonly accountId: string;
  readonly tripId: string;
  /** Lectura de la API de la que salió. */
  readonly part: string;
  readonly savedAt: number;
  readonly value: unknown;
}

/**
 * Copia sin conexión de los viajes de la cuenta (TV2-022). Base aparte de la de los viajes locales. Las
 * cuentas comparten base y se separan por clave: así comprobar que la copia sigue abierta y guardar van en
 * la misma transacción, y una pestaña con una lectura a medias no la resucita después de salir en otra.
 */
export class AccountCopyDb extends Dexie {
  static readonly NAME = 'serbaros-traveler-account-copy';
  readonly accounts!: Table<CopyAccountRecord, string>;
  readonly parts!: Table<CopyPartRecord, [string, string, string]>;

  constructor(name = AccountCopyDb.NAME, options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({
      accounts: 'accountId',
      parts: '[accountId+tripId+part], [accountId+tripId], accountId',
    });
  }
}
