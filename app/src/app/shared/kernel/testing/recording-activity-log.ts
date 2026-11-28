import { ActivityLog } from '../application/activity-log';
import type { ActivityEntry, ActivityNote } from '../domain/activity';
import type { Instant } from '../domain/time';

/** Doble de ActivityLog en memoria: guarda lo anotado, por viaje y de lo más reciente a lo antiguo. */
export class RecordingActivityLog extends ActivityLog {
  readonly entries: ActivityEntry[] = [];
  /** Si es `true`, `record` falla (para probar que la bitácora no rompe el comando). */
  failing = false;
  private n = 0;
  private readonly cleared = new Map<string, Instant>();

  async record(tripId: string, note: ActivityNote): Promise<void> {
    if (this.failing) throw new Error('Bitácora no disponible');
    this.n += 1;
    this.entries.unshift({
      id: `act-${this.n}`,
      tripId,
      at: `2026-11-28T10:00:${String(this.n).padStart(2, '0')}.000Z` as Instant,
      category: note.category,
      text: note.text,
      imported: false,
    });
  }

  async list(tripId: string): Promise<readonly ActivityEntry[]> {
    return this.entries.filter((e) => e.tripId === tripId);
  }

  recorded(tripId: string): Promise<readonly ActivityEntry[]> {
    return this.list(tripId);
  }

  async clearedAt(tripId: string): Promise<Instant | null> {
    return this.cleared.get(tripId) ?? null;
  }

  async clear(tripId: string): Promise<void> {
    this.cleared.set(tripId, `2026-11-28T10:01:${String(this.n).padStart(2, '0')}.000Z` as Instant);
    this.entries.splice(0, this.entries.length, ...this.entries.filter((e) => e.tripId !== tripId));
  }

  /** Textos anotados de un viaje, en el orden en que se anotaron. */
  texts(tripId: string): string[] {
    return this.entries
      .filter((e) => e.tripId === tripId)
      .map((e) => e.text)
      .reverse();
  }
}
