import type { Table } from 'dexie';

/**
 * Registro persistido del perfil del Viajero (C1: id, nombre, fecha de alta y notificaciones vistas).
 * Solo hay un perfil por dispositivo, guardado con la clave fija `current`.
 */
export interface ProfileRecord {
  readonly key: 'current';
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly seenNotifications: readonly string[];
}

/**
 * Tablas de Dexie accesibles desde `profile` (m11: aislamiento por feature sobre `TravelerDb`).
 * Los repositorios de `profile` inyectan este puerto en lugar de `TravelerDb` completo.
 */
export abstract class ProfileDbTables {
  abstract readonly profile: Table<ProfileRecord, 'current'>;
}

/** Marcas de la cuenta (TV2-020), en su propia base: `AccountMarksDb`. */
export interface AccountMarksRecord {
  readonly key: 'current';
  readonly entering: boolean;
  readonly account: {
    readonly id: string;
    readonly ended: boolean;
    readonly tripIds: readonly string[];
  } | null;
  readonly leaving: 'traveler' | 'provider' | null;
}

/** Tabla accesible desde `profile` (m11). */
export abstract class AccountMarksTables {
  abstract readonly marks: Table<AccountMarksRecord, 'current'>;
}
