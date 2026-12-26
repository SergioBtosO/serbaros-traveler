import { AccountCopy, type CopyAnswer } from '@/shared/kernel/application/account-copy';

/** Copia en memoria. `open` no hace falta para guardar: eso lo prueba el adaptador Dexie. */
export class FakeAccountCopy extends AccountCopy {
  readonly accounts = new Set<string>();
  readonly purged: (string | null)[] = [];
  readonly kept = new Map<string, string>();
  blocked = false;
  private readonly saved = new Map<string, unknown>();
  private readonly key = (...parts: string[]) => parts.join('|');

  parts(): readonly string[] {
    return [...this.saved.keys()].map((key) => key.split('|')[2]).sort();
  }
  async open(id: string): Promise<void> {
    this.accounts.add(id);
  }
  async contacted(): Promise<void> {
    // El plazo no se prueba aquí.
  }
  async save(id: string, tripId: string, part: string, value: unknown): Promise<void> {
    this.saved.set(this.key(id, tripId, part), value);
  }
  async read(id: string, tripId: string, part: string): Promise<CopyAnswer> {
    if (this.blocked) return { kind: 'blocked' };
    const key = this.key(id, tripId, part);
    return this.saved.has(key)
      ? { kind: 'found', value: this.saved.get(key) }
      : { kind: 'missing' };
  }
  async tripIds(id: string): Promise<readonly string[]> {
    const mine = [...this.saved.keys()].filter((key) => key.startsWith(`${id}|`));
    return [...new Set(mine.map((key) => key.split('|')[1]))];
  }
  async outdated(id: string, tripId: string, parts: readonly string[]): Promise<readonly string[]> {
    return parts.filter((part) => !this.saved.has(this.key(id, tripId, part)));
  }
  async savedAt(): Promise<number | null> {
    return null;
  }
  async forgetTrip(id: string, tripId: string): Promise<void> {
    this.drop(this.key(id, tripId, ''));
  }
  async erase(id: string): Promise<void> {
    this.accounts.delete(id);
    this.drop(`${id}|`);
  }
  async clear(): Promise<void> {
    this.saved.clear();
  }
  async purge(id: string | null): Promise<void> {
    this.purged.push(id);
  }
  async undecided(id: string): Promise<readonly string[]> {
    return [...this.accounts].filter((other) => other !== id && this.kept.get(other) !== id);
  }
  async keep(id: string, currentId: string): Promise<void> {
    this.kept.set(id, currentId);
  }
  private drop(prefix: string): void {
    for (const key of this.saved.keys()) if (key.startsWith(prefix)) this.saved.delete(key);
  }
}
