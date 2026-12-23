import { accountError, type ErrorContext } from '@/shared/infrastructure/http/account-errors';
import { ApiError } from '@/shared/infrastructure/http/api-error';
import type { Schemas, TravelerApi } from '@/shared/infrastructure/http/traveler-api';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  AccountGateway,
  type AccountAnswer,
  type AccountPerson,
} from '../../application/account-ports';

const conflict = () =>
  domainError('PROFILE_CHANGED_ELSEWHERE', 'Tu nombre cambió en otro dispositivo.');
const ERRORS: ErrorContext = { conflict, missing: conflict };

const toPerson = (me: Schemas['Me']): AccountPerson => ({
  id: me.id,
  version: me.version,
  name: me.displayName,
  email: me.email,
});

/** Identidad de la API (07, §2–§4). No pasa por `AccountApi`: es lo que permite saber si hay sesión. */
export class HttpAccountGateway extends AccountGateway {
  constructor(private readonly http: TravelerApi) {
    super();
  }

  async me(): Promise<AccountAnswer> {
    try {
      return { kind: 'signed-in', person: toPerson(await this.http.send('get', '/me', {})) };
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause;
      if (cause.code === 'SESSION_REVOKED') return { kind: 'revoked' };
      // Un 401 sin `code` puede ser del proxy: solo cuenta el de la API.
      if (cause.code === 'SESSION_EXPIRED') return { kind: 'expired' };
      return { kind: cause.code === 'NETWORK_FAILED' ? 'offline' : 'unavailable' };
    }
  }

  async rename(person: AccountPerson, name: string): Promise<Result<AccountPerson, DomainError>> {
    try {
      const me = await this.http.send('patch', '/me', {
        version: person.version,
        body: { displayName: name },
      });
      return ok(toPerson(me));
    } catch (cause) {
      if (cause instanceof ApiError) return err(accountError(cause, ERRORS));
      throw cause;
    }
  }

  async signOut(): Promise<string | null> {
    try {
      const { logoutUrl } = await this.http.signOut();
      return /^https?:$/.test(new URL(logoutUrl).protocol) ? logoutUrl : null;
    } catch {
      return null;
    }
  }
}
