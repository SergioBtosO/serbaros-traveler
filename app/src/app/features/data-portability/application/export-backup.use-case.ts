import type { Clock } from '@/shared/kernel/application/clock';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import {
  backupFileName,
  buildNativeBackup,
  DEFAULT_EXPORT_OPTIONS,
  type ExportExclusions,
  type ExportOptions,
} from '../domain/backup-format';
import { MAX_IMPORT_BYTES } from '../domain/import-limits';
import { PORTABILITY_ERRORS } from './data-portability-errors';
import type { FileExporter } from './file-exporter';
import type { Hasher } from './hasher';
import type { ProfileGateway } from './profile-gateway';
import type { TripDataGateway } from './trip-data-gateway';
import { utf8Length } from './trip-preparation';

export interface ExportSummary {
  readonly fileName: string;
  readonly checksum: string;
  readonly trips: number;
  /** Bytes UTF-8 del archivo. Con fotos incrustadas (D-46) puede pasar del tope de importación. */
  readonly sizeBytes: number;
  /** El archivo supera `MAX_IMPORT_BYTES` (50 MB, D-27): no se podrá volver a importar entero. */
  readonly exceedsImportLimit: boolean;
  readonly options: ExportOptions;
  /** Lo que no va en el archivo: la UI avisa de que no restaura el viaje completo (ADR-007). */
  readonly excluded: ExportExclusions;
}

/**
 * `ExportBackup` (TV1-024): respaldo nativo v6 de todos los viajes y el perfil. Por defecto **sin**
 * datos personales ni localizadores (D-07) y **sin** adjuntos (D-27); el usuario puede incluirlos.
 */
export class ExportBackup {
  constructor(
    private readonly gateway: TripDataGateway,
    private readonly profiles: ProfileGateway,
    private readonly hasher: Hasher,
    private readonly exporter: FileExporter,
    private readonly clock: Clock,
  ) {}

  async execute(
    options: ExportOptions = DEFAULT_EXPORT_OPTIONS,
  ): Promise<Result<ExportSummary, DomainError>> {
    try {
      // Lo que ve el Resumen: tras «Borrar historial», restaurar no lo devuelve (M3). Con «incluir
      // adjuntos», las fotos de V1 van incrustadas (D-46).
      const trips = await this.gateway.exportAll({
        activity: 'visible',
        attachments: options.includeAttachments ? 'embedded' : 'reference',
      });
      const now = this.clock.now();
      const { backup, excluded } = buildNativeBackup({
        exportedAt: now,
        activeTripId: trips[0]?.id ?? null,
        options,
        profile: await this.profiles.current(),
        trips,
      });
      const content = JSON.stringify(backup, null, 2);
      const fileName = backupFileName(now);
      const sizeBytes = utf8Length(content);
      await this.exporter.save(fileName, 'application/json', content);
      return ok({
        fileName,
        checksum: await this.hasher.sha256(content),
        trips: trips.length,
        sizeBytes,
        exceedsImportLimit: sizeBytes > MAX_IMPORT_BYTES,
        options,
        excluded,
      });
    } catch (cause) {
      return err(PORTABILITY_ERRORS.exportFailed(cause));
    }
  }
}
