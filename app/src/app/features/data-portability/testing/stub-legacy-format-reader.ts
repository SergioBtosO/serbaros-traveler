import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { ok, type Result } from '@/shared/kernel/domain/result';
import { LegacyFormatReader } from '../application/legacy-format-reader';
import type { ParsedSource } from '../domain/import-plan';

/** Doble del ACL para los tests de presentación (que no pueden importar infrastructure, DR-05). */
export class StubLegacyFormatReader extends LegacyFormatReader {
  constructor(
    public file: Result<ParsedSource, DomainError> = ok({
      format: 'native-v5',
      trips: [],
      activeTripId: null,
      profile: null,
      warnings: [],
    }),
    public storage: ParsedSource | null = null,
  ) {
    super();
  }
  parseFile(): Result<ParsedSource, DomainError> {
    return this.file;
  }
  parseStorage(): ParsedSource | null {
    return this.storage;
  }
}
