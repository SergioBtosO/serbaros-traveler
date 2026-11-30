import { domainError, type DomainError } from '../domain/domain-error';

/**
 * Fallos de los adaptadores de adjuntos (`FileStorageError.code` de `FileStorage` e `ImageCompressor`,
 * ADR-017) y el texto que ve el usuario. Es el único sitio con estos mensajes: los usan la portada
 * (`SetTripCover`, trips), la foto de la experiencia (agenda) y los recibos (finance, S06). Se leen por
 * código, sin importar infrastructure (DR-04). Todos son recuperables: lo que había guardado sigue
 * intacto y nunca se borra nada para hacer sitio (D1c-1).
 */
export const FILE_STORAGE_ERROR_CODES = [
  'FILE_MIME_NOT_ALLOWED',
  'FILE_MIME_MISMATCH',
  'FILE_TOO_LARGE',
  'FILE_QUOTA_EXCEEDED',
  'FILE_STORAGE_UNAVAILABLE',
  'IMAGE_DECODE_FAILED',
  'IMAGE_TOO_MANY_PIXELS',
] as const;
export type FileStorageErrorCode = (typeof FILE_STORAGE_ERROR_CODES)[number];

/** Qué adjunto se estaba guardando: cambia el nombre, el tipo admitido y el tope (D-27). */
export const ATTACHMENT_KINDS = ['cover', 'photo', 'receipt'] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

interface KindWords {
  /** «La portada», «La foto», «El recibo». */
  readonly the: string;
  /** Con preposición: «para la portada». */
  readonly forIt: string;
  readonly allowed: string;
  readonly maxMb: number;
  /** «una más ligera» / «uno más ligero». */
  readonly lighter: string;
  readonly unreadable: string;
}

const WORDS: Readonly<Record<AttachmentKind, KindWords>> = {
  cover: {
    the: 'La portada',
    forIt: 'para la portada',
    allowed: 'una imagen JPEG, PNG o WebP',
    maxMb: 15,
    lighter: 'Elige una más ligera',
    unreadable: 'No se pudo leer la imagen. Prueba con otra foto.',
  },
  photo: {
    the: 'La foto',
    forIt: 'para la foto',
    allowed: 'una imagen JPEG, PNG o WebP',
    maxMb: 15,
    lighter: 'Elige una más ligera',
    unreadable: 'No se pudo leer la imagen. Prueba con otra foto.',
  },
  receipt: {
    the: 'El recibo',
    forIt: 'para el recibo',
    allowed: 'una imagen JPEG, PNG o WebP, o un PDF',
    maxMb: 5,
    lighter: 'Elige uno más ligero',
    unreadable: 'No se pudo leer el archivo. Prueba con otro.',
  },
};

/** Texto que ve el usuario para un fallo de adjuntos. */
export function fileStorageErrorMessage(code: FileStorageErrorCode, kind: AttachmentKind): string {
  const w = WORDS[kind];
  const lower = w.the.charAt(0).toLowerCase() + w.the.slice(1);
  switch (code) {
    case 'FILE_MIME_NOT_ALLOWED':
      return `${w.the} tiene que ser ${w.allowed}.`;
    case 'FILE_MIME_MISMATCH':
      return kind === 'receipt'
        ? 'El archivo no es del tipo que dice ser. Prueba con otro.'
        : 'El archivo no es la imagen que dice ser. Prueba con otra.';
    case 'FILE_TOO_LARGE':
      return `${w.the} pesa más de ${w.maxMb} MB. ${w.lighter}.`;
    case 'FILE_QUOTA_EXCEEDED':
      return (
        `No queda espacio en este navegador ${w.forIt}. No se ha borrado nada: exporta un ` +
        'respaldo o quita adjuntos grandes y vuelve a intentarlo.'
      );
    case 'FILE_STORAGE_UNAVAILABLE':
      return `No se pudo guardar ${lower} en este navegador. No se ha borrado nada.`;
    case 'IMAGE_DECODE_FAILED':
      return w.unreadable;
    case 'IMAGE_TOO_MANY_PIXELS':
      return 'La imagen es demasiado grande (más de 50 megapíxeles). Prueba con otra.';
  }
}

const field = (value: unknown, key: string): unknown =>
  value && typeof value === 'object' && key in value
    ? (value as Record<string, unknown>)[key]
    : null;

/**
 * El fallo y los que envuelve (`inner` de Dexie, `cause` estándar), con un tope por si hay ciclos. Dentro
 * de una transacción, Dexie puede envolver el error del adaptador o el `QuotaExceededError` del
 * navegador (que suele llegar al confirmar, no en `put`) uno o más niveles.
 */
function* chain(cause: unknown): Generator<unknown> {
  let current = cause;
  for (let depth = 0; depth < 5 && current && typeof current === 'object'; depth++) {
    yield current;
    current = field(current, 'inner') ?? field(current, 'cause');
  }
}

const isCode = (code: unknown): code is FileStorageErrorCode =>
  typeof code === 'string' && (FILE_STORAGE_ERROR_CODES as readonly string[]).includes(code);

/** El código de adjuntos del fallo (o de uno que envuelve), o `null` si no es uno de ellos. */
export function fileStorageErrorCode(cause: unknown): FileStorageErrorCode | null {
  for (const error of chain(cause)) {
    const code = field(error, 'code');
    if (isCode(code)) return code;
    if (field(error, 'name') === 'QuotaExceededError') return 'FILE_QUOTA_EXCEEDED';
  }
  return null;
}

/** El error de adjuntos (código y texto para el usuario), o `null` si el fallo no es de adjuntos. */
export function fileStorageError(cause: unknown, kind: AttachmentKind): DomainError | null {
  const code = fileStorageErrorCode(cause);
  return code ? domainError(code, fileStorageErrorMessage(code, kind)) : null;
}
