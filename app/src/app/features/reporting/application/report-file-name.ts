import type { LocalDate } from '@/shared/kernel/domain/time';

/** Qué se descarga: el informe (Word o HTML) o el PNG del mapa. */
export type ReportFileKind = 'informe' | 'mapa';

/**
 * Nombre del archivo de un informe: `serbaros-traveler-{informe|mapa}-AAAA-MM-DD.{ext}`. La fecha es
 * la **local** del dispositivo (`Clock.today()`); el legacy usaba la UTC (`toISOString`), que de noche
 * en América daba el día siguiente. El prefijo es el del producto actual: el legacy decía «tracker».
 */
export function reportFileName(kind: ReportFileKind, date: LocalDate, extension: string): string {
  return `serbaros-traveler-${kind}-${date}.${extension}`;
}
