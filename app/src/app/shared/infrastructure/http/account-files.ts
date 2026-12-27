import type { AccountTrips } from '@/shared/kernel/application/account-trips';
import {
  fileStorageError,
  type AttachmentKind,
} from '@/shared/kernel/application/file-storage-errors';
import type { IdGenerator } from '@/shared/kernel/application/id-generator';
import type { ImageCompressor } from '@/shared/kernel/application/image-compressor';
import {
  RECEIPT_MAX_BYTES,
  sniffReceiptMime,
} from '@/shared/kernel/application/receipt-validation';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import type { FileRef } from '@/shared/kernel/domain/file-ref';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import type { AccountApi } from './account-api';
import { accountError, type ErrorContext } from './account-errors';
import { ApiError } from './api-error';
import type { Schemas } from './traveler-api';

export type FilePurpose = Schemas['RequestUploadRequest']['purpose'];

const KINDS: Readonly<Record<FilePurpose, AttachmentKind>> = {
  cover: 'cover',
  'experience-photo': 'photo',
  'booking-receipt': 'receipt',
  'payment-receipt': 'receipt',
};

const rejected = () =>
  domainError('ACCOUNT_FILE_REJECTED', 'La cuenta no ha aceptado el archivo. Vuelve a elegirlo.');

/** Fallos de archivos con su propio texto. Los usa también quien enlaza el archivo. */
export const FILE_PROBLEMS: Readonly<Record<string, () => DomainError>> = {
  FILE_NOT_ALLOWED: rejected,
  FILE_NOT_READY: rejected,
  STORAGE_UNAVAILABLE: () =>
    domainError(
      'ACCOUNT_FILES_UNAVAILABLE',
      'Ahora no se pueden guardar archivos en tu cuenta. Inténtalo más tarde.',
    ),
  FILE_TRANSFER_FAILED: () =>
    domainError(
      'ACCOUNT_FILE_NOT_SENT',
      'No se ha podido enviar el archivo. Comprueba la conexión e inténtalo otra vez.',
    ),
};
const FILES: ErrorContext = {
  conflict: rejected,
  missing: rejected,
  codes: {
    ...FILE_PROBLEMS,
    // Al pedir la subida solo puede ser el espacio de la cuenta (09, §6).
    COLLECTION_LIMIT_REACHED: () =>
      domainError(
        'ACCOUNT_SPACE_FULL',
        'No queda espacio para archivos en tu cuenta. Quita alguno que ya no necesites.',
      ),
  },
};

/** 5 MB por una red móvil lenta. */
const TRANSFER_TIMEOUT_MS = 120_000;
/** Las imágenes recientes no se vuelven a pedir. Solo en memoria: los archivos no se copian (`D-92`). */
const MEMORY_BYTES = 60 * 1024 * 1024;
/** El visor pide todas las fotos de un viaje a la vez, y hay límite de peticiones. */
const READS_AT_ONCE = 4;
const METADATA_SCAN_BYTES = 256 * 1024;
const METADATA_MARKS = ['Exif\0', 'ns.adobe.com/xap', 'Photoshop 3.0'];

interface Sending {
  readonly tripId: TripId;
  readonly fileId: FileId;
  readonly body: Blob;
  ref: FileRef | null;
}

/**
 * Archivos de los viajes de la cuenta (TV2-027; 09, §5). El navegador habla con el almacén con una dirección
 * temporal: pedirla, enviar y verificar. Enlazar el archivo es de cada feature. Es el único sitio que habla
 * con el almacén.
 */
export class AccountFiles {
  /** Repetir la acción con el mismo archivo no lo envía dos veces ni gasta otro id. */
  private readonly sent = new WeakMap<Blob, Sending>();
  private readonly memory = new Map<string, Blob>();
  private readonly reading = new Map<string, Promise<Blob>>();
  private remembered = 0;
  private owner: string | null = null;
  private free = READS_AT_ONCE;
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly api: AccountApi,
    private readonly accounts: AccountTrips,
    private readonly ids: IdGenerator,
    private readonly compressor: ImageCompressor,
    private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  // ------------------------------------------------------------ enviar

  /** Deja un archivo listo para enlazar. No va dentro de `AccountApi.command`: pararía la cola del viaje. */
  upload(
    tripId: TripId,
    purpose: FilePurpose,
    original: Blob,
  ): Promise<Result<FileRef, DomainError>> {
    // La portada llega ya preparada; la foto, tal como se eligió (RN-50).
    return this.uploadOnce(tripId, purpose, original, () =>
      purpose === 'experience-photo'
        ? this.compressor.compress(original, 'photo')
        : this.clean(purpose, original),
    );
  }

  /** Lo mismo con algo que ya ha pasado por `clean`. */
  uploadClean(
    tripId: TripId,
    purpose: FilePurpose,
    body: Blob,
  ): Promise<Result<FileRef, DomainError>> {
    return this.uploadOnce(tripId, purpose, body, async () => body);
  }

  private async uploadOnce(
    tripId: TripId,
    purpose: FilePurpose,
    original: Blob,
    prepare: () => Promise<Blob>,
  ): Promise<Result<FileRef, DomainError>> {
    try {
      const known = this.sent.get(original);
      const retry = known?.tripId === tripId ? known : null;
      if (retry?.ref) return ok(retry.ref);
      const sending: Sending = retry ?? {
        tripId,
        fileId: this.ids.next() as FileId,
        body: await prepare(),
        ref: null,
      };
      this.sent.set(original, sending);
      try {
        sending.ref = await this.send(tripId, purpose, sending.fileId, sending.body);
      } catch (cause) {
        // Lo que la cuenta ha rechazado no se arregla repitiéndolo con el mismo id.
        const refused = cause instanceof ApiError && !cause.isAmbiguous && !cause.isUnprocessed;
        if (refused) this.forget(original);
        throw cause;
      }
      return ok(sending.ref);
    } catch (cause) {
      return err(fileProblem(cause, purpose));
    }
  }

  /** El archivo ya está enlazado, o no se va a poder enlazar: el siguiente intento empieza de cero. */
  forget(original: Blob): void {
    this.sent.delete(original);
  }

  /** Envía unos bytes ya limpios con un id decidido antes, como los de una subida única. */
  async send(tripId: TripId, purpose: FilePurpose, fileId: FileId, body: Blob): Promise<FileRef> {
    let link: Schemas['PresignedUpload'];
    try {
      link = await this.api.exchange('post', '/trips/{tripId}/uploads', {
        path: { tripId },
        body: {
          fileId,
          purpose,
          mimeType: body.type,
          sizeBytes: body.size,
        } as Schemas['RequestUploadRequest'],
      });
    } catch (cause) {
      // Puede que un envío anterior llegara hasta el final y solo se perdiera su respuesta.
      if (!(cause instanceof ApiError) || cause.code !== 'ID_ALREADY_EXISTS') throw cause;
      return this.verify(tripId, fileId);
    }
    await this.transfer(link.url, { method: 'PUT', headers: link.headers, body });
    return this.verify(tripId, fileId);
  }

  private async verify(tripId: TripId, fileId: FileId): Promise<FileRef> {
    const { mimeType, sizeBytes } = await this.api.exchange(
      'post',
      '/trips/{tripId}/files/{fileId}/verify',
      { path: { tripId, fileId } },
    );
    return { fileId, mimeType, sizeBytes };
  }

  /**
   * Lo que sale del dispositivo no lleva la ubicación ni los datos de la cámara (`D-157`). Los recibos en
   * imagen se vuelven a guardar en alta calidad, porque aquí se conservan tal cual. Los PDF no se tocan.
   */
  async clean(purpose: FilePurpose, original: Blob): Promise<Blob> {
    const mime = await sniffReceiptMime(original);
    if (purpose === 'cover' || purpose === 'experience-photo') {
      if (mime === 'image/jpeg' && !(await hasMetadata(original))) return typed(original, mime);
      return this.compressor.compress(original, purpose === 'cover' ? 'cover' : 'photo');
    }
    if (mime === 'application/pdf') return typed(original, mime);
    const whole = await this.compressor.compress(original, 'receipt').catch((cause: unknown) => {
      // Un móvil con poca memoria puede no con la imagen entera.
      if (fileStorageError(cause, 'receipt')?.code !== 'IMAGE_DECODE_FAILED') throw cause;
      return null;
    });
    if (whole && whole.size <= RECEIPT_MAX_BYTES) return whole;
    return this.compressor.compress(original, 'receiptSmall');
  }

  // ------------------------------------------------------------ leer

  /** `null` si ahora no se puede leer, también sin conexión: los archivos no están en la copia (`D-92`). */
  async read(tripId: TripId, fileId: FileId): Promise<Blob | null> {
    const account = this.accounts.account();
    if (account !== this.owner) this.forgetAll(account);
    const known = this.memory.get(fileId);
    if (known) {
      // El último usado, al final: se olvidan antes los demás.
      this.memory.delete(fileId);
      this.memory.set(fileId, known);
      return known;
    }
    if (this.api.copying()) return null;
    let download = this.reading.get(fileId);
    if (!download) {
      download = this.download(tripId, fileId);
      this.reading.set(fileId, download);
    }
    try {
      const blob = await download;
      if (this.owner === account && !this.memory.has(fileId)) this.remember(fileId, blob);
      return blob;
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause;
      return null;
    } finally {
      if (this.reading.get(fileId) === download) this.reading.delete(fileId);
    }
  }

  private forgetAll(account: string | null): void {
    this.memory.clear();
    this.reading.clear();
    this.remembered = 0;
    this.owner = account;
  }

  private async download(tripId: TripId, fileId: FileId): Promise<Blob> {
    if (this.free > 0) this.free--;
    else await new Promise<void>((resolve) => this.waiting.push(resolve));
    try {
      const { url } = await this.api.exchange(
        'get',
        '/trips/{tripId}/files/{fileId}/download-url',
        { path: { tripId, fileId } },
      );
      const response = await this.transfer(url, { method: 'GET' });
      const blob = await response.blob().catch(() => {
        throw new ApiError('FILE_TRANSFER_FAILED', 0);
      });
      // Se pinta por lo que es, no por lo que diga la respuesta.
      const mime = await sniffReceiptMime(blob);
      if (!mime) throw new ApiError('FILE_TRANSFER_FAILED', 0);
      return typed(blob, mime);
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.free++;
    }
  }

  private remember(fileId: string, blob: Blob): void {
    this.memory.set(fileId, blob);
    this.remembered += blob.size;
    for (const [id, old] of this.memory) {
      if (this.remembered <= MEMORY_BYTES) return;
      this.memory.delete(id);
      this.remembered -= old.size;
    }
  }

  /** Sin cookies y solo con las cabeceras firmadas. La dirección es un permiso: ni se guarda ni se registra. */
  private async transfer(url: string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetchFn(url, {
        ...init,
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
      });
    } catch {
      throw new ApiError('FILE_TRANSFER_FAILED', 0);
    }
    if (!response.ok) throw new ApiError('FILE_TRANSFER_FAILED', 0);
    return response;
  }
}

const typed = (blob: Blob, mime: string): Blob =>
  blob.type === mime ? blob : blob.slice(0, blob.size, mime);

export function fileProblem(cause: unknown, purpose: FilePurpose): DomainError {
  if (cause instanceof ApiError) return accountError(cause, FILES);
  const own = fileStorageError(cause, KINDS[purpose]);
  if (own) return own;
  throw cause;
}

/** Busca las marcas de EXIF, XMP e IPTC al principio del archivo, donde van en un JPEG. */
async function hasMetadata(image: Blob): Promise<boolean> {
  const bytes = new Uint8Array(await image.slice(0, METADATA_SCAN_BYTES).arrayBuffer());
  const text = new TextDecoder('latin1').decode(bytes);
  return METADATA_MARKS.some((mark) => text.includes(mark));
}
