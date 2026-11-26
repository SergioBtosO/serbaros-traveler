import type { Clock } from '@/shared/kernel/application/clock';
import type { LocalDataEraser } from '@/shared/kernel/application/local-data-eraser';
import { domainError, type DomainError } from '@/shared/kernel/domain/domain-error';
import { err, ok, type Result } from '@/shared/kernel/domain/result';
import { buildLegacyDump, legacyDumpFileName } from '../domain/legacy-dump';
import { PORTABILITY_ERRORS } from './data-portability-errors';
import type { FileExporter } from './file-exporter';
import type { LegacyNoticeState } from './legacy-notice-state';
import {
  LEGACY_KEY_ORDER,
  LEGACY_KEYS,
  type LegacyKey,
  type LegacyStorageReader,
} from './legacy-storage-reader';

/** Claves que cuentan como «datos de la versión anterior» (el tema solo no basta, D-30). */
const DATA_KEYS: readonly LegacyKey[] = [
  LEGACY_KEYS.multitripV4,
  LEGACY_KEYS.savedMapV3,
  LEGACY_KEYS.savedMapV2,
  LEGACY_KEYS.profileV1,
];

export interface LegacyDataStatus {
  /** ¿Quedan claves legacy con datos en este navegador? */
  readonly hasLegacyData: boolean;
  /** ¿Se muestra el aviso al arrancar? Solo si hay datos y no se cerró con «Empezar de cero». */
  readonly showNotice: boolean;
}

/** `GetLegacyDataStatusQuery` (D-30): qué mostrar sobre los datos de la versión anterior. */
export class GetLegacyDataStatusQuery {
  constructor(
    private readonly storage: LegacyStorageReader,
    private readonly notice: LegacyNoticeState,
  ) {}

  async execute(): Promise<LegacyDataStatus> {
    const snapshot = await this.storage.read();
    const hasLegacyData = DATA_KEYS.some((k) => (snapshot[k] ?? '') !== '');
    if (!hasLegacyData) return { hasLegacyData, showNotice: false };
    return { hasLegacyData, showNotice: !(await this.notice.isDismissed()) };
  }
}

export interface LegacyExportSummary {
  readonly fileName: string;
  /** Claves incluidas (solo nombres, nunca contenido). */
  readonly keys: readonly LegacyKey[];
}

/**
 * `ExportLegacyData` (D-30): descarga una copia **completa** de las claves legacy, sin transformar y
 * con PII. Exige que el Viajero haya confirmado el aviso de datos personales. No escribe ni borra
 * ninguna clave legacy.
 */
export class ExportLegacyData {
  constructor(
    private readonly storage: LegacyStorageReader,
    private readonly exporter: FileExporter,
    private readonly clock: Clock,
  ) {}

  async execute(confirmation: {
    readonly personalDataAcknowledged: boolean;
  }): Promise<Result<LegacyExportSummary, DomainError>> {
    if (!confirmation.personalDataAcknowledged) {
      return err(
        domainError('LEGACY_EXPORT_NOT_CONFIRMED', 'Hay que aceptar el aviso de datos personales'),
      );
    }
    try {
      const snapshot = await this.storage.read();
      const keys = LEGACY_KEY_ORDER.filter((k) => snapshot[k] !== null);
      if (!DATA_KEYS.some((k) => (snapshot[k] ?? '') !== '')) {
        return err(domainError('LEGACY_DATA_NOT_FOUND', 'No hay datos de la versión anterior'));
      }
      const now = this.clock.now();
      const fileName = legacyDumpFileName(now);
      const dump = buildLegacyDump(snapshot, now);
      await this.exporter.save(fileName, 'application/json', JSON.stringify(dump, null, 2));
      return ok({ fileName, keys });
    } catch (cause) {
      return err(PORTABILITY_ERRORS.exportFailed(cause));
    }
  }
}

/**
 * `DismissLegacyNotice` (D-30, «Empezar de cero»): cierra el aviso para siempre tras confirmar (D-21).
 * V1 empieza vacío; **no** borra ni reescribe las claves legacy, que se pueden seguir exportando desde
 * `/respaldo`.
 */
export class DismissLegacyNotice {
  constructor(
    private readonly notice: LegacyNoticeState,
    private readonly clock: Clock,
  ) {}

  async execute(confirmation: { readonly confirmed: boolean }): Promise<Result<true, DomainError>> {
    if (!confirmation.confirmed) {
      return err(domainError('START_FRESH_NOT_CONFIRMED', 'Empezar de cero exige confirmación'));
    }
    try {
      await this.notice.dismiss(this.clock.now());
      return ok(true);
    } catch (cause) {
      return err(PORTABILITY_ERRORS.storageUnavailable(cause));
    }
  }
}

/**
 * `EraseAllData` (D-26, m11): borra todo lo de IndexedDB tras confirmar (D-21). La UI ofrece antes
 * descargar un respaldo. No toca `localStorage` (claves legacy ni tema).
 */
export class EraseAllData {
  constructor(private readonly eraser: LocalDataEraser) {}

  async execute(confirmation: { readonly confirmed: boolean }): Promise<Result<true, DomainError>> {
    if (!confirmation.confirmed) {
      return err(domainError('ERASE_NOT_CONFIRMED', 'Borrar todos los datos exige confirmación'));
    }
    try {
      await this.eraser.eraseAll();
      return ok(true);
    } catch (cause) {
      return err(domainError('ERASE_FAILED', `No se pudo borrar: ${describe(cause)}`));
    }
  }
}

const describe = (cause: unknown): string => (cause instanceof Error ? cause.name : typeof cause);
