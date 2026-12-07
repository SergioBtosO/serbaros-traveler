export interface AppVersionSnapshot {
  readonly swEnabled: boolean;
  readonly hash: string | null;
  readonly timestamp: number | null;
}

/**
 * Puerto de consulta de versión/estado del Service Worker para «Acerca de» (sin acoplar features a `core/`).
 */
export abstract class AppVersionPort {
  abstract readVersion(): Promise<AppVersionSnapshot>;
  abstract checkForUpdate(): Promise<boolean>;
}
