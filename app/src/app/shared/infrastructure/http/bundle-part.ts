import { InjectionToken } from '@angular/core';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { TripId } from '@/shared/kernel/domain/ids';
import type { Schemas } from './traveler-api';

/** Un adjunto del dispositivo y su sitio: el id del viaje, de la reserva o del pago, o la clave de la experiencia. */
export interface BundleAttachment {
  readonly purpose: Schemas['RequestUploadRequest']['purpose'];
  readonly owner: string;
  readonly file: FileRef;
  readonly name: string;
}

/** Lo que pone una feature en la subida de un viaje del dispositivo a la cuenta (TV2-023; 03, §5). */
export interface BundlePart {
  /** Sin citar ningún archivo: eso lo hace la subida, si la persona quiere y cuando ya están preparados. */
  readonly data: Partial<Omit<Schemas['TripBundle'], 'formatVersion' | 'files'>>;
  /** Registros guardados que la app no sabe leer. Con uno solo, el viaje no se sube. */
  readonly unreadable: number;
  readonly attachments: readonly BundleAttachment[];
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
