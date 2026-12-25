import { InjectionToken } from '@angular/core';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Schemas } from './traveler-api';

/** Lo que pone una feature en la subida de un viaje del dispositivo a la cuenta (TV2-023; 03, §5). */
export interface BundlePart {
  /** Los adjuntos no van hasta `TV2-016` (`D-144`): sus referencias salen vacías. */
  readonly data: Partial<Omit<Schemas['TripBundle'], 'formatVersion' | 'files'>>;
  /** Registros guardados que la app no sabe leer. Con uno solo, el viaje no se sube. */
  readonly unreadable: number;
  /** Adjuntos que se quedan en el dispositivo. */
  readonly attachments: number;
  /** Subgrupos de la versión anterior que aún no están en el viaje. */
  readonly legacyGroups?: readonly Schemas['Group'][];
  readonly netBalances?: Schemas['ImportTripRequest']['netBalances'];
  /** Ficha de quien usa el dispositivo. */
  readonly myMemberId?: string | null;
}

export abstract class BundlePartReader {
  /** `null` si el viaje no está en el dispositivo. Lo que devuelve no se guarda en ningún sitio. */
  abstract read(tripId: TripId): Promise<BundlePart | null>;
}

/** Uno por feature. Solo se componen en la ruta de la subida. */
export const BUNDLE_PARTS = new InjectionToken<readonly BundlePartReader[]>('BUNDLE_PARTS');
