import { AccountCopy } from '@/shared/kernel/application/account-copy';
import { FakeAccountCopy } from '@/shared/kernel/testing/memory-account-copy';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { ok, type Result } from '@/shared/kernel/domain/result';
import {
  AccountGateway,
  AccountMarkStore,
  AccountNavigator,
  AccountSwitch,
  NO_MARKS,
  type AccountAnswer,
  type AccountMarks,
  type AccountPerson,
} from '../application/account-ports';

/** Marcas en memoria. Dos sesiones con el mismo objeto son dos pestañas. */
export class InMemoryAccountMarkStore extends AccountMarkStore {
  failing = false;
  constructor(public marks: AccountMarks = NO_MARKS) {
    super();
  }
  async read(): Promise<AccountMarks> {
    if (this.failing) throw new DOMException('No disponible', 'UnknownError');
    return this.marks;
  }
  async write(marks: AccountMarks): Promise<void> {
    if (this.failing) throw new DOMException('Cuota superada', 'QuotaExceededError');
    this.marks = marks;
  }
}

export class FakeAccountGateway extends AccountGateway {
  calls = 0;
  answer: AccountAnswer = { kind: 'expired' };
  logoutUrl: string | null = 'https://acceso.example/fin';
  async me(): Promise<AccountAnswer> {
    this.calls++;
    return this.answer;
  }
  async rename(person: AccountPerson, name: string): Promise<Result<AccountPerson, DomainError>> {
    this.calls++;
    return ok({ ...person, name, version: person.version + 1 });
  }
  async signOut(): Promise<string | null> {
    this.calls++;
    return this.logoutUrl;
  }
}

export class FixedAccountSwitch extends AccountSwitch {
  constructor(public value: boolean | null = false) {
    super();
  }
  async enabled(): Promise<boolean | null> {
    return this.value;
  }
}

export class RecordingAccountNavigator extends AccountNavigator {
  readonly visited: string[] = [];
  back = false;
  returnTo = () => '/viajes';
  enter = (returnTo: string) => void this.visited.push(`entrar ${returnTo}`);
  leave = (url: string) => void this.visited.push(`salir ${url}`);
  open = (path: string) => void this.visited.push(path);
  cameBack = () => this.back;
}

/** Sin cuenta ni forma de tenerla, que es como se usa la app si no se dice otra cosa. */
export const provideNoAccountDoubles = () => [
  { provide: AccountMarkStore, useValue: new InMemoryAccountMarkStore() },
  { provide: AccountSwitch, useValue: new FixedAccountSwitch() },
  { provide: AccountGateway, useValue: new FakeAccountGateway() },
  { provide: AccountNavigator, useValue: new RecordingAccountNavigator() },
  { provide: AccountCopy, useValue: new FakeAccountCopy() },
];
