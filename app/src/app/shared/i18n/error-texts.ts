import {
  fileStorageErrorMessage,
  type AttachmentKind,
  type FileStorageErrorCode,
} from '@/shared/kernel/application/file-storage-errors';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { defineTexts } from './define-texts';

const UNKNOWN_EN = 'Something went wrong. Please try again.';

/**
 * Fallos de la cuenta en inglés, por código. En español ya vienen redactados en `DomainError.message`.
 * `npm run check:texts` falla si aparece un código `ACCOUNT_*` sin su texto aquí.
 */
const ACCOUNT_EN: Readonly<Record<string, string>> = {
  ACCOUNT_OFFLINE:
    'Trips in your account need a connection. Check whether the change shows up before repeating it.',
  ACCOUNT_UNAVAILABLE: 'The service is not responding. Try again later.',
  ACCOUNT_UNREADABLE: 'Your account could not be read.',
  ACCOUNT_SESSION_ENDED: 'Your session has ended. Sign in again.',
  ACCOUNT_SIGN_IN_TO_SAVE: 'Sign in to your account to save the trip there.',
  ACCOUNT_PERMISSION_DENIED: 'You do not have permission to do this.',
  ACCOUNT_RATE_LIMITED: 'Too many requests. Wait a moment.',
  ACCOUNT_REQUEST_REJECTED: 'Some information is not valid or is too long.',
  ACCOUNT_BALANCE_NOT_SEEN: 'Check the updated balance before confirming.',
  ACCOUNT_FILE_REJECTED: 'Your account did not accept the file. Choose it again.',
  ACCOUNT_FILES_UNAVAILABLE: 'Files cannot be saved to your account right now. Try again later.',
  ACCOUNT_FILE_NOT_SENT: 'The file could not be sent. Check your connection and try again.',
  ACCOUNT_SPACE_FULL:
    'There is no space left for files in your account. Remove any you no longer need.',
  ACCOUNT_COPY_NO_SPACE:
    'There is no room for another copy: your account has reached its limit of trips or file space.',
  ACCOUNT_COPY_FILES_UNAVAILABLE:
    'The trip’s files cannot be copied right now, so it was not duplicated. Try again later.',
  ACCOUNT_ATTACHMENT_CHANGED:
    'The trip changed in your account while an attachment was being sent. Try again.',
  ACCOUNT_SAVED_WITHOUT_RECEIPT:
    'The details were saved, but the receipt change was not. Edit the item in Bookings to try again.',
  ACCOUNT_TRIP_UPLOADED:
    'This trip is already in your account and is read-only here. Sign in to change it, or duplicate it.',
};

const ATTACHMENT_EN: Readonly<
  Record<AttachmentKind, { it: string; allowed: string; maxMb: number }>
> = {
  cover: { it: 'cover', allowed: 'a JPEG, PNG or WebP image', maxMb: 15 },
  photo: { it: 'photo', allowed: 'a JPEG, PNG or WebP image', maxMb: 15 },
  receipt: { it: 'receipt', allowed: 'a JPEG, PNG or WebP image, or a PDF', maxMb: 5 },
};

function attachmentEn(code: FileStorageErrorCode, kind: AttachmentKind): string {
  const { it, allowed, maxMb } = ATTACHMENT_EN[kind];
  switch (code) {
    case 'FILE_MIME_NOT_ALLOWED':
      return `The ${it} must be ${allowed}.`;
    case 'FILE_MIME_MISMATCH':
      return kind === 'receipt'
        ? 'The file is not the type it claims to be. Try another one.'
        : 'The file is not the image it claims to be. Try another one.';
    case 'FILE_TOO_LARGE':
      return `The ${it} is larger than ${maxMb} MB. Choose a smaller one.`;
    case 'FILE_QUOTA_EXCEEDED':
      return (
        `There is no space left in this browser for the ${it}. Nothing was deleted: export a ` +
        'backup or remove large attachments and try again.'
      );
    case 'FILE_STORAGE_UNAVAILABLE':
      return `The ${it} could not be saved in this browser. Nothing was deleted.`;
    case 'IMAGE_DECODE_FAILED':
      return kind === 'receipt'
        ? 'The file could not be read. Try another one.'
        : 'The image could not be read. Try another photo.';
    case 'IMAGE_TOO_MANY_PIXELS':
      return 'The image is too large (over 50 megapixels). Try another one.';
  }
}

const TEXTS = defineTexts(
  {
    actionFailed: 'No se pudo completar la acción.',
    any: (error: DomainError): string => error.message,
    attachment: fileStorageErrorMessage,
  },
  {
    actionFailed: 'The action could not be completed.',
    any: (error) => ACCOUNT_EN[error.code] ?? UNKNOWN_EN,
    attachment: attachmentEn,
  },
);

/** Texto de un error que se enseña tal cual llega. */
export const errorText = (error: DomainError): string => TEXTS().any(error);

/** Texto de los fallos propios de la cuenta (`ACCOUNT_*`), o `null` si el error es de otra clase. */
export const accountErrorText = (error: DomainError): string | null =>
  error.code.startsWith('ACCOUNT_') ? errorText(error) : null;

/** Texto de un fallo al guardar una portada, una foto o un recibo. */
export const attachmentErrorText = (code: FileStorageErrorCode, kind: AttachmentKind): string =>
  TEXTS().attachment(code, kind);

/** Cuando no se sabe qué ha fallado. */
export const actionFailedText = (): string => TEXTS().actionFailed;
