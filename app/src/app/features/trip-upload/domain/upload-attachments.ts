import type { UploadBundle, UploadFile } from './upload-bundle';

export type AttachmentPurpose = UploadFile['purpose'];

/** Portada, recibo o foto de un viaje del dispositivo. */
export interface UploadAttachment {
  readonly purpose: AttachmentPurpose;
  /** De quién es: el viaje, la reserva, el pago o la clave de la experiencia. La subida los conserva. */
  readonly owner: string;
  /** Id del archivo en el dispositivo. En la cuenta lleva otro. */
  readonly fileId: string;
  readonly name: string;
}

/** Lo que hay en la cuenta en el sitio de un adjunto. */
export type AccountSlot =
  | { readonly kind: 'ready' }
  /** Ya no está su viaje, su reserva, su pago o su experiencia: no hay dónde ponerlo. */
  | { readonly kind: 'gone' }
  | { readonly kind: 'empty'; readonly version: number | null }
  /** Se anunció con la subida y no ha llegado. Solo valen esos mismos bytes. */
  | {
      readonly kind: 'pending';
      readonly version: number | null;
      readonly fileId: string;
      readonly mimeType: string;
      readonly sizeBytes: number;
    };

export const attachmentKey = ({ purpose, owner }: Pick<UploadAttachment, 'purpose' | 'owner'>) =>
  `${purpose} ${owner}`;

/** Los recibos de pagos solo se pueden poner al subir el viaje: van primero, por si algo se interrumpe. */
export const inSendingOrder = (
  attachments: readonly UploadAttachment[],
): readonly UploadAttachment[] => [
  ...attachments.filter(({ purpose }) => purpose === 'payment-receipt'),
  ...attachments.filter(({ purpose }) => purpose !== 'payment-receipt'),
];

/** Un archivo listo, con el id que tendrá en la cuenta. */
export interface PreparedAttachment {
  readonly attachment: UploadAttachment;
  readonly file: UploadFile;
}

/**
 * Cita en el viaje los archivos preparados, cada uno en su sitio y una sola vez, que es lo que comprueba la
 * API. Un recibo sin archivo tampoco lleva nombre: diría que hay algo que no se puede abrir.
 */
export function withAttachments<B extends UploadBundle>(
  bundle: B,
  prepared: readonly PreparedAttachment[],
): B {
  const byKey = new Map(prepared.map((entry) => [attachmentKey(entry.attachment), entry]));
  const at = (purpose: AttachmentPurpose, owner: string) =>
    byKey.get(attachmentKey({ purpose, owner }));
  const receipt = (purpose: AttachmentPurpose, owner: string) => {
    const found = at(purpose, owner);
    return {
      receiptFileId: found?.file.fileId ?? null,
      receiptName: found?.attachment.name ?? '',
    };
  };
  return {
    ...bundle,
    trip: { ...bundle.trip, coverFileId: at('cover', bundle.trip.id)?.file.fileId ?? null },
    bookingItems: bundle.bookingItems.map((item) => ({
      ...item,
      ...receipt('booking-receipt', item.id),
    })),
    payments: bundle.payments.map((payment) => ({
      ...payment,
      ...receipt('payment-receipt', payment.id),
    })),
    experiences: bundle.experiences.map((experience) => ({
      ...experience,
      photoFileId: at('experience-photo', experience.itemKey)?.file.fileId ?? null,
    })),
    files: prepared.map(({ file }) => file),
  };
}
