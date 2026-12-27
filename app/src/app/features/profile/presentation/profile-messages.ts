import { accountErrorText, actionFailedText } from '@/shared/i18n/error-texts';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { PROFILE_TEXTS } from './profile.texts';

/** Traduce los códigos de error de profile a textos para el Viajero (hexagonal-architecture §11). */
export function profileErrorMessage(error: DomainError): string {
  const texts: Readonly<Record<string, string>> = PROFILE_TEXTS().errors;
  return texts[error.code] ?? accountErrorText(error) ?? actionFailedText();
}
