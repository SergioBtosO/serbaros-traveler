import { AccountApi } from '@/shared/infrastructure/http/account-api';
import type { ErrorContext } from '@/shared/infrastructure/http/account-errors';
import { ApiError } from '@/shared/infrastructure/http/api-error';
import type { Schemas, TravelerApi } from '@/shared/infrastructure/http/traveler-api';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { ok, type Result } from '@/shared/kernel/domain/result';

export type Account = Schemas['Me'];

const conflict = () =>
  domainError('PROFILE_CHANGED_ELSEWHERE', 'Tu perfil cambió en otro dispositivo.');
const ERRORS: ErrorContext = { conflict, missing: conflict };

/**
 * Cuenta de quien ha entrado (TV2-011). **No se compone todavía**: es la base de la historia de acceso.
 * El Viajero del dispositivo (`TravelerProfileRepository`) no cambia.
 */
export class AccountProfileApi {
  constructor(
    private readonly http: TravelerApi,
    private readonly api: AccountApi,
  ) {}

  /** `null` si no hay sesión. Es lo que permite saberlo, así que no pasa por `AccountTrips`. */
  async me(): Promise<Account | null> {
    try {
      return await this.http.send('get', '/me', {});
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) return null;
      throw cause;
    }
  }

  rename(account: Account, displayName: string): Promise<Result<Account, DomainError>> {
    return this.api.command('perfil', ERRORS, async () =>
      ok(
        await this.api.change('patch', '/me', {
          version: account.version,
          body: { displayName: displayName.trim() },
        }),
      ),
    );
  }

  markNotificationsSeen(keys: readonly string[]): Promise<void> {
    return this.api.change('post', '/me/seen-notifications', { body: { keys } });
  }
}
