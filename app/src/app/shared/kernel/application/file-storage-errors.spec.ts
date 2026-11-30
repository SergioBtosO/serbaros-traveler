import {
  ATTACHMENT_KINDS,
  FILE_STORAGE_ERROR_CODES,
  fileStorageError,
  fileStorageErrorCode,
  fileStorageErrorMessage,
} from './file-storage-errors';

const withCode = (code: string) => Object.assign(new Error(code), { code });

describe('Mensajes de FileStorageError (ADR-017): un solo módulo para portada, foto y recibo', () => {
  it.each(FILE_STORAGE_ERROR_CODES)('%s se reconoce por su código', (code) => {
    expect(fileStorageErrorCode(withCode(code))).toBe(code);
  });

  it('la cuota que llega al confirmar (QuotaExceededError, directo o en `inner`) es FILE_QUOTA_EXCEEDED', () => {
    const direct = Object.assign(new Error('q'), { name: 'QuotaExceededError' });
    const viaDexie = Object.assign(new Error('abort'), { name: 'AbortError', inner: direct });
    expect(fileStorageErrorCode(direct)).toBe('FILE_QUOTA_EXCEEDED');
    expect(fileStorageErrorCode(viaDexie)).toBe('FILE_QUOTA_EXCEEDED');
  });

  it('busca en la cadena de errores envueltos (`inner` de Dexie o `cause`), con tope', () => {
    const quota = Object.assign(new Error('q'), { name: 'QuotaExceededError' });
    const twice = Object.assign(new Error('a'), {
      name: 'AbortError',
      inner: Object.assign(new Error('b'), { inner: quota }),
    });
    expect(fileStorageErrorCode(twice)).toBe('FILE_QUOTA_EXCEEDED');
    expect(fileStorageErrorCode(new Error('x', { cause: withCode('FILE_TOO_LARGE') }))).toBe(
      'FILE_TOO_LARGE',
    );
    const loop: { inner?: unknown } = {};
    loop.inner = loop;
    expect(fileStorageErrorCode(loop)).toBeNull();
  });

  it('cualquier otro fallo no es de adjuntos', () => {
    expect(fileStorageErrorCode(new Error('x'))).toBeNull();
    expect(fileStorageErrorCode(withCode('TRIP_NOT_FOUND'))).toBeNull();
    expect(fileStorageErrorCode(null)).toBeNull();
    expect(fileStorageError(new Error('x'), 'cover')).toBeNull();
  });

  it.each(ATTACHMENT_KINDS)('cada código tiene un texto propio y distinto para «%s»', (kind) => {
    const messages = FILE_STORAGE_ERROR_CODES.map((code) => fileStorageErrorMessage(code, kind));
    expect(new Set(messages).size).toBe(FILE_STORAGE_ERROR_CODES.length);
    for (const [i, message] of messages.entries()) {
      expect(message).not.toContain(FILE_STORAGE_ERROR_CODES[i]!);
    }
  });

  it.each(ATTACHMENT_KINDS)(
    'la cuota de «%s» avisa de que no se ha borrado nada y de cómo liberar espacio',
    (kind) => {
      const message = fileStorageErrorMessage('FILE_QUOTA_EXCEEDED', kind);
      expect(message).toContain('No se ha borrado nada');
      expect(message).toContain('exporta un respaldo');
    },
  );

  it('nombra el adjunto y sus topes (D-27): imágenes 15 MB, recibos 5 MB y PDF', () => {
    expect(fileStorageErrorMessage('FILE_MIME_NOT_ALLOWED', 'cover')).toBe(
      'La portada tiene que ser una imagen JPEG, PNG o WebP.',
    );
    expect(fileStorageErrorMessage('FILE_MIME_NOT_ALLOWED', 'photo')).toBe(
      'La foto tiene que ser una imagen JPEG, PNG o WebP.',
    );
    expect(fileStorageErrorMessage('FILE_MIME_NOT_ALLOWED', 'receipt')).toContain('PDF');
    expect(fileStorageErrorMessage('FILE_TOO_LARGE', 'photo')).toContain('15 MB');
    expect(fileStorageErrorMessage('FILE_TOO_LARGE', 'receipt')).toContain('5 MB');
    expect(fileStorageErrorMessage('FILE_QUOTA_EXCEEDED', 'photo')).toContain(
      'No queda espacio en este navegador para la foto.',
    );
    expect(fileStorageErrorMessage('IMAGE_DECODE_FAILED', 'photo')).toBe(
      'No se pudo leer la imagen. Prueba con otra foto.',
    );
    expect(fileStorageErrorMessage('IMAGE_TOO_MANY_PIXELS', 'cover')).toContain('50 megapíxeles');
  });

  it('fileStorageError devuelve el código y el texto del adjunto', () => {
    const error = fileStorageError(withCode('FILE_TOO_LARGE'), 'cover');
    expect(error).toEqual({
      code: 'FILE_TOO_LARGE',
      message: fileStorageErrorMessage('FILE_TOO_LARGE', 'cover'),
    });
  });
});
