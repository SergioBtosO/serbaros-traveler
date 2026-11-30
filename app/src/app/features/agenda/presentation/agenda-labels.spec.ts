import { domainError } from '@/shared/kernel/domain/domain-error';
import { PHOTO_FILE_ERROR_CODES } from '../application/photo-errors';
import { agendaErrorMessage } from './agenda-labels';

const GENERIC = 'No se pudo completar la acción.';

describe('agendaErrorMessage: fallos de la foto (M3, ADR-017, D1c-1)', () => {
  it.each(PHOTO_FILE_ERROR_CODES)('%s tiene un mensaje propio y recuperable', (code) => {
    const message = agendaErrorMessage(domainError(code, code));
    expect(message).not.toBe(GENERIC);
    expect(message).not.toContain(code);
  });

  it('cada código tiene un texto distinto', () => {
    const messages = PHOTO_FILE_ERROR_CODES.map((code) =>
      agendaErrorMessage(domainError(code, '')),
    );
    expect(new Set(messages).size).toBe(PHOTO_FILE_ERROR_CODES.length);
  });

  it('la cuota avisa de que no se ha borrado nada y de cómo liberar espacio', () => {
    const message = agendaErrorMessage(domainError('FILE_QUOTA_EXCEEDED', ''));
    expect(message).toContain('No se ha borrado nada');
    expect(message).toContain('exporta un respaldo');
  });

  it('los 50 megapíxeles se explican', () => {
    expect(agendaErrorMessage(domainError('IMAGE_TOO_MANY_PIXELS', ''))).toContain(
      '50 megapíxeles',
    );
  });
});
