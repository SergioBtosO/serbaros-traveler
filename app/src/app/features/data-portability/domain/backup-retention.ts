/**
 * Retención de los snapshots locales (m8 de la segunda opinión de S03): se conservan los
 * `BACKUPS_KEPT_PER_REASON` más recientes **de cada motivo** (antes de migrar, de importar, de
 * restaurar…), para que una racha de importaciones no se lleve el respaldo previo a la migración.
 * La UI avisa de la regla y de qué respaldo se borrará con el siguiente del mismo motivo.
 */
export const BACKUPS_KEPT_PER_REASON = 5;

export interface RetainedBackup {
  readonly id: string;
  readonly createdAt: string;
  readonly reason: string;
}

/** Ids que sobran: los más antiguos de cada motivo por encima de `keep`. */
export function backupsToPrune(
  backups: readonly RetainedBackup[],
  keep: number = BACKUPS_KEPT_PER_REASON,
): string[] {
  const byReason = new Map<string, RetainedBackup[]>();
  for (const b of backups) byReason.set(b.reason, [...(byReason.get(b.reason) ?? []), b]);
  const prune: string[] = [];
  for (const list of byReason.values()) {
    const newestFirst = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    prune.push(...newestFirst.slice(keep).map((b) => b.id));
  }
  return prune;
}

/**
 * Respaldo que se borrará al crear el siguiente del mismo motivo (para avisar antes de podar), o
 * `null` si aún hay hueco.
 */
export function nextToPrune(
  backups: readonly RetainedBackup[],
  reason: string,
  keep: number = BACKUPS_KEPT_PER_REASON,
): string | null {
  const same = backups
    .filter((b) => b.reason === reason)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return same.length >= keep ? same[0]!.id : null;
}
