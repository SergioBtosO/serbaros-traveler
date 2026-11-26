import type { Clock } from '@/shared/kernel/application/clock';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { checkImportSize } from '../domain/import-limits';
import { buildImportPlan, type ImportPlan } from '../domain/import-plan';
import { PORTABILITY_ERRORS } from './data-portability-errors';
import type { LegacyFormatReader } from './legacy-format-reader';
import type { TripDataGateway } from './trip-data-gateway';

/** Archivo elegido por el usuario, ya leído como texto por la presentación (`FilePicker`). */
export interface ImportFile {
  readonly sizeBytes: number;
  readonly text: string;
}

/**
 * `PreviewImport` (ADR-014, pasos 2–6): límite de tamaño (D-27), detección y validación del formato
 * en el ACL y vista previa con recuentos, avisos y conflictos por `id`/`legacyId`. **No escribe nada.**
 */
export class PreviewImport {
  constructor(
    private readonly reader: LegacyFormatReader,
    private readonly gateway: TripDataGateway,
    private readonly clock: Clock,
  ) {}

  async execute(file: ImportFile): Promise<Result<ImportPlan, DomainError>> {
    const size = checkImportSize(file.sizeBytes);
    if (!size.ok) return size;
    const parsed = this.reader.parseFile(file.text, this.clock.now());
    if (!parsed.ok) return parsed;
    try {
      return ok(buildImportPlan(parsed.value, await this.gateway.list()));
    } catch (cause) {
      return err(PORTABILITY_ERRORS.storageUnavailable(cause));
    }
  }
}
