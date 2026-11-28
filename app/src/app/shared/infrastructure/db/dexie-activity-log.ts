import { Injectable, inject } from '@angular/core';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import { Clock } from '@/shared/kernel/application/clock';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import {
  ACTIVITY_LIMIT,
  isActivityCategory,
  type ActivityEntry,
  type ActivityNote,
} from '@/shared/kernel/domain/activity';
import type { Instant } from '@/shared/kernel/domain/time';
import type { ActivityRecord } from './activity-tables';
import { TravelerDb } from './traveler-db';

/** Clave de `meta` con el momento de «Borrar historial» de un viaje. */
export const activityClearedKey = (tripId: string) => `activity-cleared:${tripId}`;

const toEntry = (r: ActivityRecord): ActivityEntry | null =>
  isActivityCategory(r.category)
    ? {
        id: r.id,
        tripId: r.tripId,
        at: r.at as Instant,
        category: r.category,
        text: r.text,
        imported: false,
      }
    : null;

/**
 * Adaptador de ActivityLog (RN-10) sobre TravelerDb:
 * - las entradas de V1 van en la tabla `activity`, recortadas a las 50 más recientes del viaje;
 * - el historial legacy importado sigue en `legacyPayloads` (lo conserva el respaldo) y aquí solo se
 *   lee, en el formato del payload pendiente (`history: [{ id, ts, category, message }]`);
 * - «Borrar historial» borra las de V1 y guarda en `meta` desde cuándo se ocultan las importadas: no
 *   reescribe datos legacy (AGENTS.md: no borrar datos legacy sin respaldo).
 */
@Injectable()
export class DexieActivityLog extends ActivityLog {
  private readonly db = inject(TravelerDb);
  private readonly ids = inject(IdGenerator);
  private readonly clock = inject(Clock);

  async record(tripId: string, note: ActivityNote): Promise<void> {
    await this.db.transaction('rw', this.db.activity, async () => {
      await this.db.activity.add({
        id: this.ids.next(),
        tripId,
        at: this.clock.now(),
        category: note.category,
        text: note.text,
      });
      const keys = await this.db.activity
        .where('[tripId+at]')
        .between([tripId, ''], [tripId, '￿'])
        .reverse()
        .primaryKeys();
      if (keys.length > ACTIVITY_LIMIT)
        await this.db.activity.bulkDelete(keys.slice(ACTIVITY_LIMIT));
    });
  }

  async recorded(tripId: string): Promise<readonly ActivityEntry[]> {
    const rows = await this.db.activity
      .where('[tripId+at]')
      .between([tripId, ''], [tripId, '￿'])
      .reverse()
      .toArray();
    return rows.flatMap((r) => toEntry(r) ?? []);
  }

  async list(tripId: string): Promise<readonly ActivityEntry[]> {
    const [own, imported, cleared] = await Promise.all([
      this.recorded(tripId),
      this.imported(tripId),
      this.clearedAt(tripId),
    ]);
    const visible = cleared ? imported.filter((e) => e.at > cleared) : imported;
    return [...own, ...visible]
      .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
      .slice(0, ACTIVITY_LIMIT);
  }

  async clearedAt(tripId: string): Promise<Instant | null> {
    const mark = await this.db.meta.get(activityClearedKey(tripId));
    return mark ? (mark.value as Instant) : null;
  }

  async clear(tripId: string): Promise<void> {
    const at = this.clock.now();
    await this.db.transaction('rw', this.db.activity, this.db.meta, async () => {
      await this.db.activity.where('tripId').equals(tripId).delete();
      await this.db.meta.put({ key: activityClearedKey(tripId), value: at, updatedAt: at });
    });
  }

  /** Historial legacy del payload pendiente; un registro ilegible se trata como vacío. */
  private async imported(tripId: string): Promise<readonly ActivityEntry[]> {
    const record = await this.db.legacyPayloads.get(tripId);
    if (!record) return [];
    let history: unknown;
    try {
      history = (JSON.parse(record.payload) as { history?: unknown }).history;
    } catch {
      return [];
    }
    if (!Array.isArray(history)) return [];
    return history.flatMap((h: unknown) => {
      const item = h as Partial<Record<'id' | 'ts' | 'category' | 'message', unknown>>;
      if (typeof item.id !== 'string' || typeof item.ts !== 'string') return [];
      const category =
        typeof item.category === 'string' && isActivityCategory(item.category)
          ? item.category
          : 'trip';
      return [
        {
          id: item.id,
          tripId,
          at: item.ts as Instant,
          category,
          text: typeof item.message === 'string' ? item.message : '',
          imported: true,
        },
      ];
    });
  }
}
