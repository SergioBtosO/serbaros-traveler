import Dexie from 'dexie';
import {
  AccountCopy,
  COPY_MAX_DAYS,
  type CopyAnswer,
} from '@/shared/kernel/application/account-copy';
import type { AccountCopyDb } from './account-copy-db';

const MAX_MS = COPY_MAX_DAYS * 24 * 60 * 60_000;
/** Basta con anotar el contacto de vez en cuando: el plazo se mide en días. */
const CONTACT_EVERY_MS = 5 * 60_000;

/** Un reloj atrasado tampoco alarga el plazo. */
const expired = (lastContactAt: number) => Math.abs(Date.now() - lastContactAt) > MAX_MS;

/** Adaptador Dexie de AccountCopy. */
export class DexieAccountCopy extends AccountCopy {
  private readonly noted = new Map<string, number>();

  constructor(private readonly db: AccountCopyDb) {
    super();
  }

  async open(accountId: string): Promise<void> {
    const now = Date.now();
    await this.db.accounts.put({ accountId, lastContactAt: now });
    this.noted.set(accountId, now);
  }

  async contacted(accountId: string): Promise<void> {
    const now = Date.now();
    if (now - (this.noted.get(accountId) ?? 0) < CONTACT_EVERY_MS) return;
    this.noted.set(accountId, now);
    await this.db.accounts.update(accountId, { lastContactAt: now });
  }

  async save(accountId: string, tripId: string, part: string, value: unknown): Promise<void> {
    await this.db.transaction('rw', this.db.accounts, this.db.parts, async () => {
      if (!(await this.db.accounts.get(accountId))) return;
      await this.db.parts.put({ accountId, tripId, part, savedAt: Date.now(), value });
    });
  }

  async read(accountId: string, tripId: string, part: string): Promise<CopyAnswer> {
    const account = await this.db.accounts.get(accountId);
    if (!account) return { kind: 'missing' };
    if (expired(account.lastContactAt)) return { kind: 'blocked' };
    const record = await this.db.parts.get([accountId, tripId, part]);
    return record ? { kind: 'found', value: record.value } : { kind: 'missing' };
  }

  async tripIds(accountId: string): Promise<readonly string[]> {
    const keys = await this.db.parts.where({ accountId }).primaryKeys();
    return [...new Set(keys.map(([, tripId]) => tripId))];
  }

  async outdated(
    accountId: string,
    tripId: string,
    parts: readonly string[],
    since: number,
  ): Promise<readonly string[]> {
    const saved = new Map(
      (await this.partsOf(accountId, tripId).toArray()).map((r) => [r.part, r.savedAt]),
    );
    return parts.filter((part) => (saved.get(part) ?? 0) < since);
  }

  async savedAt(accountId: string, tripId: string): Promise<number | null> {
    const records = await this.partsOf(accountId, tripId).toArray();
    return records.length ? Math.min(...records.map((r) => r.savedAt)) : null;
  }

  async forgetTrip(accountId: string, tripId: string): Promise<void> {
    await this.partsOf(accountId, tripId).delete();
  }

  async erase(accountId: string): Promise<void> {
    await this.ifExists(() =>
      this.db.transaction('rw', this.db.accounts, this.db.parts, async () => {
        await this.db.accounts.delete(accountId);
        await this.db.parts.where({ accountId }).delete();
      }),
    );
  }

  async clear(): Promise<void> {
    await this.ifExists(() => this.db.parts.clear());
  }

  async purge(currentAccountId: string | null): Promise<void> {
    await this.ifExists(async () => {
      for (const { accountId, lastContactAt } of await this.db.accounts.toArray()) {
        if (accountId !== currentAccountId && expired(lastContactAt)) await this.erase(accountId);
      }
    });
  }

  async undecided(currentAccountId: string): Promise<readonly string[]> {
    const found: string[] = [];
    await this.ifExists(async () => {
      for (const { accountId, lastContactAt, keptBy } of await this.db.accounts.toArray()) {
        if (accountId === currentAccountId || keptBy === currentAccountId) continue;
        if (expired(lastContactAt)) continue;
        if (await this.db.parts.where({ accountId }).count()) found.push(accountId);
      }
    });
    return found;
  }

  async keep(accountId: string, currentAccountId: string): Promise<void> {
    await this.db.accounts.update(accountId, { keptBy: currentAccountId });
  }

  private partsOf(accountId: string, tripId: string) {
    return this.db.parts.where('[accountId+tripId]').equals([accountId, tripId]);
  }

  /**
   * Quien nunca ha entrado con una cuenta no estrena una base vacía. No sirve `Dexie.exists`: para saberlo,
   * crea la base y la borra, y se llevaría la que otra llamada esté estrenando a la vez.
   */
  private async ifExists(work: () => Promise<unknown>): Promise<void> {
    if (this.db.isOpen() || (await Dexie.getDatabaseNames()).includes(this.db.name)) await work();
  }
}
