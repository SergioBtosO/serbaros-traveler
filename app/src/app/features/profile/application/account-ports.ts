import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { Result } from '@/shared/kernel/domain/result';

/** Quien ha entrado con su cuenta. El correo solo se muestra: no se guarda en el dispositivo. */
export interface AccountPerson {
  readonly id: string;
  readonly version: number;
  /** `null` hasta que la persona lo escribe la primera vez. */
  readonly name: string | null;
  readonly email: string | null;
}

export type AccountAnswer =
  | { readonly kind: 'signed-in'; readonly person: AccountPerson }
  /** Sin sesión vigente. Caducar no es salir: solo `revoked` olvida los viajes (07, §4). */
  | { readonly kind: 'expired' | 'revoked' }
  /** No se sabe: nunca equivale a «sin sesión». */
  | { readonly kind: 'offline' | 'unavailable' };

/** Puerto de salida: identidad de la API. */
export abstract class AccountGateway {
  abstract me(): Promise<AccountAnswer>;
  abstract rename(person: AccountPerson, name: string): Promise<Result<AccountPerson, DomainError>>;
  /** Cierra la sesión de Traveler. Devuelve dónde cerrar la del proveedor, o `null` si no se pudo. */
  abstract signOut(): Promise<string | null>;
}

/** Lo que el dispositivo recuerda de la cuenta entre cargas. Sin nombre, correo ni tokens. */
export interface AccountMarks {
  /** Salió hacia la pantalla de acceso y aún no se sabe si entró. */
  readonly entering: boolean;
  readonly account: {
    readonly id: string;
    /** La sesión caducó: sus viajes no se pueden leer hasta volver a entrar. */
    readonly ended: boolean;
    readonly tripIds: readonly string[];
  } | null;
  /** Cierre a medias: falta el de Traveler, o solo el del proveedor (07, §4). */
  readonly leaving: 'traveler' | 'provider' | null;
}

export const NO_MARKS: AccountMarks = { entering: false, account: null, leaving: null };

export abstract class AccountMarkStore {
  abstract read(): Promise<AccountMarks>;
  abstract write(marks: AccountMarks): Promise<void>;
}

/** Si este despliegue tiene cuentas. `null` si no se puede saber (sin conexión). */
export abstract class AccountSwitch {
  abstract enabled(): Promise<boolean | null>;
}

/** Va en la salida del proveedor, que la devuelve en la dirección de vuelta (`state` de OpenID Connect). */
export const SIGNED_OUT_PARAM = 'state';

/** Entrar y salir son navegaciones completas, no rutas de la app. */
export abstract class AccountNavigator {
  /** Ruta actual, si la API la admite para volver; si no, «Mis viajes». */
  abstract returnTo(): string;
  abstract enter(returnTo: string): void;
  abstract leave(logoutUrl: string): void;
  /** Carga una página de la app desde cero: ningún dato en memoria sobrevive a la cuenta. */
  abstract open(path: string): void;
  /** Esta carga es la vuelta del proveedor tras cerrar allí la sesión, no abrir la app. */
  abstract cameBack(): boolean;
}
