import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { isThemeName, type ThemeName } from '../domain/theme';
import type { ThemePreferenceStore } from './theme-preference-store';

/** Comando SetTheme (puerto de entrada). Valida el tema y lo persiste. */
export class SetTheme {
  constructor(private readonly store: ThemePreferenceStore) {}

  execute(theme: unknown): Result<ThemeName, DomainError> {
    if (!isThemeName(theme)) {
      return err(domainError('THEME_INVALID', `Tema no válido: ${String(theme)}`));
    }
    if (!this.store.write(theme)) {
      return err(domainError('THEME_NOT_PERSISTED', 'No se pudo guardar el tema'));
    }
    return ok(theme);
  }
}
