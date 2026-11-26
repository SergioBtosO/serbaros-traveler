import type { Provider } from '@angular/core';
import { Clock } from '@/shared/kernel/application/clock';
import { FileExporter } from './application/file-exporter';
import {
  DismissLegacyNotice,
  EraseLegacyStorage,
  ExportLegacyData,
  GetLegacyDataStatusQuery,
} from './application/legacy-data.use-cases';
import { LegacyNoticeState } from './application/legacy-notice-state';
import { LegacyStorageEraser } from './application/legacy-storage-eraser';
import { LegacyStorageReader } from './application/legacy-storage-reader';
import { DexieLegacyNoticeState } from './infrastructure/dexie/dexie-legacy-notice-state';
import { BrowserFileExporter } from './infrastructure/file/browser-file-exporter';
import { BrowserLegacyStorageEraser } from './infrastructure/legacy-storage/browser-legacy-storage-eraser';
import { BrowserLegacyStorageReader } from './infrastructure/legacy-storage/browser-legacy-storage-reader';

/**
 * Composición del aviso de datos legacy (D-30, D-37). Son proveedores de componente (no de entorno):
 * el aviso se monta con `@defer` en la raíz y así su código queda fuera del bundle inicial (ADR-023).
 * Solo necesita el kernel de la raíz (`Clock`, `DataPortabilityDbTables`).
 */
export const LEGACY_NOTICE_PROVIDERS: Provider[] = [
  { provide: LegacyStorageReader, useFactory: () => new BrowserLegacyStorageReader() },
  { provide: LegacyStorageEraser, useFactory: () => new BrowserLegacyStorageEraser() },
  { provide: FileExporter, useClass: BrowserFileExporter },
  { provide: LegacyNoticeState, useClass: DexieLegacyNoticeState },
  {
    provide: GetLegacyDataStatusQuery,
    useFactory: (s: LegacyStorageReader, n: LegacyNoticeState) =>
      new GetLegacyDataStatusQuery(s, n),
    deps: [LegacyStorageReader, LegacyNoticeState],
  },
  {
    provide: ExportLegacyData,
    useFactory: (s: LegacyStorageReader, e: FileExporter, c: Clock, n: LegacyNoticeState) =>
      new ExportLegacyData(s, e, c, n),
    deps: [LegacyStorageReader, FileExporter, Clock, LegacyNoticeState],
  },
  {
    provide: DismissLegacyNotice,
    useFactory: (n: LegacyNoticeState, c: Clock) => new DismissLegacyNotice(n, c),
    deps: [LegacyNoticeState, Clock],
  },
  {
    provide: EraseLegacyStorage,
    useFactory: (e: LegacyStorageEraser, n: LegacyNoticeState, c: Clock) =>
      new EraseLegacyStorage(e, n, c),
    deps: [LegacyStorageEraser, LegacyNoticeState, Clock],
  },
];
