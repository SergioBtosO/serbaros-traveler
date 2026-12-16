import { Injectable, inject } from '@angular/core';
import { ExportTripAgenda, RestoreTripAgenda } from '@/features/agenda/public-api';
import { ExportTripBookings, RestoreTripBookings } from '@/features/bookings/public-api';
import { ExportTripFinance, RestoreTripFinance } from '@/features/finance/public-api';
import { GetTripPlanQuery, ImportTripPlan } from '@/features/planning/public-api';
import { RestoreTravelerProfile } from '@/features/profile/public-api';
import { DeleteTrip, ImportTrip, ListTripsQuery } from '@/features/trips/public-api';
import { DataPortabilityDbTables } from '@/shared/infrastructure/db/data-portability-tables';
import { ActivityLog } from '@/shared/kernel/application/activity-log';
import { Clock } from '@/shared/kernel/application/clock';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import { IdGenerator } from '@/shared/kernel/application/id-generator';
import { TransactionRunner } from '@/shared/kernel/application/transaction-runner';
import { ACTIVITY_LIMIT } from '@/shared/kernel/domain/activity';
import type { FileMimeType, FileRef } from '@/shared/kernel/domain/file-ref';
import { isUuid } from '@/shared/kernel/domain/id';
import type { FileId, TripId } from '@/shared/kernel/domain/ids';
import {
  TripDataGateway,
  type ConformedTrips,
  type ExportAllOptions,
  type ExportedActivity,
  type ExportedAttachments,
  type TripChanges,
} from '../../application/trip-data-gateway';
import { consumedParts, joinConsumed, splitConsumed } from '../../domain/consumed-legacy';
import type { ExistingTripSummary, ImportWarning } from '../../domain/import-plan';
import { IMAGE_MIME, RECEIPT_MIME, inspectDataUrl } from '../../domain/import-limits';
import type {
  NativeAgenda,
  NativeBookingItem,
  NativeBookings,
  NativeExperience,
  NativeFileRef,
  NativeFinance,
  NativePayment,
  NativeSections,
} from '../../domain/native-sections';
import { pendingHasContent, type PendingTripPayload } from '../../domain/pending-trip-payload';
import type { ConsumedLegacy, PortableTrip } from '../../domain/portable-trip';
import { blobToDataUrl, dataUrlToBlob } from '../file/data-url';
import { fromDomain, toDomain } from '../trips/portable-trip-mapper';
import { fromPayloadRecord, toPayloadRecord } from './dexie-pending-trip-payload-store';

/** Error que deshace la transacción cuando un borrado previo no se puede hacer. */
export class TripReplaceError extends Error {
  override readonly name = 'TripReplaceError';
}

type Warn = (code: ImportWarning['code'], detail: string) => void;

interface FileToRestore {
  readonly fileId: FileId;
  readonly mimeType: FileMimeType;
  readonly blob: Blob;
}

/** Portada de la sección nativa ya conformada (M2): referencia y, si venía incrustada, la imagen. */
type NativeCover = Pick<NativeSections, 'cover' | 'coverData'>;

interface KeyedAttachmentToStore {
  readonly key: string;
  readonly file: FileToRestore;
}

/**
 * Adaptador de `TripDataGateway` sobre trips, planning, bookings, agenda y las tablas de
 * data-portability (B1, opción A; adenda S05 de ADR-005).
 *
 * `apply` hace todo dentro de `TransactionRunner.run(...)`: borra con `DeleteTrip` (que también borra
 * el payload pendiente, la agenda, las reservas y los `files` del viaje), guarda con
 * `ImportTrip`/`ImportTripPlan` (que validan y lanzan), escribe `legacyPayloads`, restaura reservas y
 * agenda con sus marcas de consumo, las fotos, las revocaciones de `MigrationRecord` y el perfil. Si
 * algo lanza, no queda nada escrito. Dentro solo se espera a repositorios y a `FileStorage`: el mapeo y
 * la lectura de blobs se hacen antes.
 */
@Injectable()
export class DexieTripDataGateway extends TripDataGateway {
  private readonly tx = inject(TransactionRunner);
  private readonly tables = inject(DataPortabilityDbTables);
  private readonly clock = inject(Clock);
  private readonly activity = inject(ActivityLog);
  private readonly listTrips = inject(ListTripsQuery);
  private readonly importTrip = inject(ImportTrip);
  private readonly deleteTrip = inject(DeleteTrip);
  private readonly importPlan = inject(ImportTripPlan);
  private readonly getPlan = inject(GetTripPlanQuery);
  private readonly restoreProfile = inject(RestoreTravelerProfile);
  private readonly exportBookings = inject(ExportTripBookings);
  private readonly restoreBookings = inject(RestoreTripBookings);
  private readonly exportAgenda = inject(ExportTripAgenda);
  private readonly restoreAgenda = inject(RestoreTripAgenda);
  private readonly exportFinance = inject(ExportTripFinance);
  private readonly restoreFinance = inject(RestoreTripFinance);
  private readonly files = inject(FileStorage);
  private readonly ids = inject(IdGenerator);

  async list(): Promise<readonly ExistingTripSummary[]> {
    return (await this.listTrips.execute()).map((t) => ({
      id: t.id,
      legacyId: t.legacyId ?? null,
      title: t.definition.title,
    }));
  }

  async exportAll(options: ExportAllOptions = {}): Promise<readonly PortableTrip[]> {
    const activity = options.activity ?? 'complete';
    const allTrips = await this.listTrips.execute();
    const idFilter = options.tripIds ? new Set(options.tripIds) : null;
    const trips = idFilter ? allTrips.filter((t) => idFilter.has(t.id)) : allTrips;
    const out: PortableTrip[] = [];
    for (const trip of trips) {
      const plan = await this.getPlan.execute(trip.id);
      const record = await this.tables.legacyPayloads.get(trip.id);
      const portable = fromDomain(trip, plan, record ? fromPayloadRecord(record) : null);
      const native = await this.exportNative(
        trip.id,
        trip.definition.cover,
        options.attachments ?? 'reference',
      );
      out.push(await this.withRecordedActivity(withNative(portable, native, activity), activity));
    }
    return out;
  }

  /**
   * Secciones nativas del viaje (adenda S05/S06 de ADR-005) y su portada de V1 (M2); `null` si no hay nada.
   * Con `embedded`, la portada, las fotos y los recibos cuyo blob está en el dispositivo van como data URL (D-46).
   */
  private async exportNative(
    tripId: TripId,
    coverRef: FileRef | null,
    attachments: ExportedAttachments,
  ): Promise<NativeSections | null> {
    const [bookings, agenda, finance] = await Promise.all([
      this.exportBookings.execute(tripId),
      this.exportAgenda.execute(tripId),
      this.exportFinance.execute(tripId),
    ]);
    if (!bookings && !agenda && !finance && !coverRef) return null;
    const cover: NativeCover = coverRef
      ? {
          cover: {
            fileId: coverRef.fileId,
            mimeType: coverRef.mimeType,
            sizeBytes: coverRef.sizeBytes,
          },
        }
      : {};
    if (coverRef && attachments === 'embedded') {
      const blob = await this.files.get(coverRef.fileId);
      if (blob) Object.assign(cover, { coverData: await blobToDataUrl(blob, coverRef.mimeType) });
    }
    if (attachments === 'reference') {
      return { bookings, agenda, ...(finance ? { finance } : {}), ...cover };
    }
    // D-46: con «incluir adjuntos», fotos y recibos cuyo blob está en el dispositivo van como data URL.
    let exportedBookings = bookings;
    if (bookings) {
      const items: NativeBookingItem[] = [];
      for (const item of bookings.items) {
        const blob = item.receipt ? await this.files.get(item.receipt.fileId as FileId) : null;
        items.push(
          blob && item.receipt
            ? { ...item, receiptData: await blobToDataUrl(blob, item.receipt.mimeType) }
            : item,
        );
      }
      exportedBookings = { ...bookings, items };
    }
    let exportedAgenda = agenda;
    if (agenda) {
      const experiences: NativeExperience[] = [];
      for (const e of agenda.experiences) {
        const blob = e.photo ? await this.files.get(e.photo.fileId as FileId) : null;
        experiences.push(
          blob && e.photo ? { ...e, photoData: await blobToDataUrl(blob, e.photo.mimeType) } : e,
        );
      }
      exportedAgenda = { ...agenda, experiences };
    }
    let exportedFinance = finance;
    if (finance) {
      const payments: NativePayment[] = [];
      for (const p of finance.payments) {
        const blob = p.receipt ? await this.files.get(p.receipt.fileId as FileId) : null;
        payments.push(
          blob && p.receipt
            ? { ...p, receiptData: await blobToDataUrl(blob, p.receipt.mimeType) }
            : p,
        );
      }
      exportedFinance = { ...finance, payments };
    }
    return {
      bookings: exportedBookings,
      agenda: exportedAgenda,
      ...(exportedFinance ? { finance: exportedFinance } : {}),
      ...cover,
    };
  }

  /**
   * Suma al historial del respaldo las entradas de la bitácora escritas en V1 (RN-10), junto a las
   * importadas, de la más reciente a la más antigua y como máximo 50, en el formato legacy. Con
   * `visible`, las importadas anteriores al último «Borrar historial» (`clearedAt`) no van: restaurar
   * borra la marca y, sin el corte, haría reaparecer lo borrado (M3). Con `complete` van todas.
   */
  private async withRecordedActivity(
    trip: PortableTrip,
    activity: ExportedActivity,
  ): Promise<PortableTrip> {
    const [own, cleared] = await Promise.all([
      this.activity.recorded(trip.id),
      activity === 'visible' ? this.activity.clearedAt(trip.id) : Promise.resolve(null),
    ]);
    if (own.length === 0 && cleared === null) return trip;
    const imported = cleared === null ? trip.history : trip.history.filter((h) => h.ts > cleared);
    const history = [
      ...own.map((e) => ({ id: e.id, ts: e.at, category: e.category, message: e.text })),
      ...imported,
    ]
      .sort((a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0))
      .slice(0, ACTIVITY_LIMIT);
    return { ...trip, history };
  }

  async conform(trips: readonly PortableTrip[]): Promise<ConformedTrips> {
    const warnings: ImportWarning[] = [];
    const at = this.clock.now();
    const conformed: PortableTrip[] = [];
    for (const t of trips) {
      const d = toDomain(t, at, warnings);
      const core = fromDomain(d.trip, d.plan, d.pending);
      const v1 = t.v1 ? await this.conformNative(t, t.v1, warnings) : null;
      conformed.push(canonical(core, v1, t.legacyConsumed));
    }
    return { trips: conformed, warnings };
  }

  /**
   * Cada feature deja solo sus registros legibles (aviso `INVALID_RECORD_SKIPPED`). Las fotos se
   * resuelven aquí, sin escribir: incrustada y válida (D-27, D-46) → se guardará; referencia cuyo blob
   * está en el dispositivo (restaurar) → se conserva; si no, se quita con `ATTACHMENT_DROPPED`. Una foto
   * que no vale nunca aborta el resto.
   */
  private async conformNative(
    trip: PortableTrip,
    v1: NativeSections,
    warnings: ImportWarning[],
  ): Promise<NativeSections | null> {
    const tripId = trip.id as TripId;
    const warn: Warn = (code, detail) =>
      warnings.push({ code, tripId: trip.legacy?.id || trip.id, detail });
    let bookings: NativeBookings | null = null;
    if (v1.bookings) {
      const r = this.restoreBookings.conform(tripId, v1.bookings);
      if (r.skipped > 0) warn('INVALID_RECORD_SKIPPED', `v1.bookings:${r.skipped}`);
      const embedded = new Map(
        v1.bookings.items.flatMap((i): [string, string][] =>
          typeof i.receiptData === 'string' ? [[i.id, i.receiptData]] : [],
        ),
      );
      if (r.data) {
        const items: NativeBookingItem[] = [];
        for (const item of r.data.items) {
          items.push(await this.conformBookingReceipt(item, embedded.get(item.id), warn));
        }
        bookings = { ...r.data, items };
      }
    }
    let agenda: NativeAgenda | null = null;
    if (v1.agenda) {
      const r = this.restoreAgenda.conform(tripId, v1.agenda);
      if (r.skipped > 0) warn('INVALID_RECORD_SKIPPED', `v1.agenda:${r.skipped}`);
      const embedded = new Map(
        v1.agenda.experiences.flatMap((e): [string, string][] =>
          typeof e.photoData === 'string' ? [[e.itemKey, e.photoData]] : [],
        ),
      );
      if (r.data) {
        const experiences: NativeExperience[] = [];
        for (const e of r.data.experiences) {
          experiences.push(await this.conformPhoto(e, embedded.get(e.itemKey), warn));
        }
        agenda = { ...r.data, experiences };
      }
    }
    let finance: NativeFinance | null = null;
    if (v1.finance) {
      const r = this.restoreFinance.conform(tripId, v1.finance);
      if (r.skipped > 0) warn('INVALID_RECORD_SKIPPED', `v1.finance:${r.skipped}`);
      const embedded = new Map(
        v1.finance.payments.flatMap((p): [string, string][] =>
          typeof p.receiptData === 'string' ? [[p.id, p.receiptData]] : [],
        ),
      );
      if (r.data) {
        const payments: NativePayment[] = [];
        for (const p of r.data.payments) {
          payments.push(await this.conformReceipt(p, embedded.get(p.id), warn));
        }
        finance = { ...r.data, payments };
      }
    }
    const cover = await this.conformCover(v1, warn);
    return bookings || agenda || finance || cover.cover
      ? { bookings, agenda, ...(finance ? { finance } : {}), ...cover }
      : null;
  }

  /**
   * Portada de V1 (M2), con el mismo criterio que las fotos (D-27, D-46): incrustada y válida → se
   * guardará con un `fileId` UUID; referencia cuyo blob está en el dispositivo (restaurar) → se conserva;
   * si no, se quita con `ATTACHMENT_DROPPED`. Nunca aborta el resto del viaje.
   */
  private async conformCover(v1: NativeSections, warn: Warn): Promise<NativeCover> {
    const fileId = (ref: NativeFileRef | null | undefined) =>
      ref && isUuid(ref.fileId) ? ref.fileId : this.ids.next();
    if (v1.coverData !== undefined) {
      const info = inspectDataUrl(v1.coverData, 'image');
      if (info.ok) {
        return {
          cover: {
            fileId: fileId(v1.cover),
            mimeType: info.value.mime,
            sizeBytes: info.value.bytes,
          },
          coverData: v1.coverData,
        };
      }
      warn('ATTACHMENT_DROPPED', `v1.cover:${info.error}`);
      return {};
    }
    const ref = v1.cover;
    if (!ref) return {};
    const usable =
      isUuid(ref.fileId) &&
      (IMAGE_MIME as readonly string[]).includes(ref.mimeType) &&
      (await this.files.get(ref.fileId as FileId)) !== null;
    if (usable) return { cover: ref };
    warn('ATTACHMENT_DROPPED', 'v1.cover:FILE_NOT_ON_DEVICE');
    return {};
  }

  private async conformAttachmentRef(
    ref: NativeFileRef | null,
    data: string | undefined,
    kind: 'image' | 'receipt',
    warnKey: string,
    warn: Warn,
  ): Promise<{ readonly ref: NativeFileRef | null; readonly data?: string }> {
    if (data !== undefined) {
      const info = inspectDataUrl(data, kind);
      if (info.ok) {
        return {
          ref: {
            fileId: ref && isUuid(ref.fileId) ? ref.fileId : this.ids.next(),
            mimeType: info.value.mime,
            sizeBytes: info.value.bytes,
          },
          data,
        };
      }
      warn('ATTACHMENT_DROPPED', `${warnKey}:${info.error}`);
      return { ref: null };
    }
    if (!ref) return { ref: null };
    const allowed: readonly string[] = kind === 'image' ? IMAGE_MIME : RECEIPT_MIME;
    if (
      isUuid(ref.fileId) &&
      allowed.includes(ref.mimeType) &&
      (await this.files.get(ref.fileId as FileId))
    ) {
      return { ref };
    }
    warn('ATTACHMENT_DROPPED', `${warnKey}:FILE_NOT_ON_DEVICE`);
    return { ref: null };
  }

  private async conformPhoto(
    e: NativeExperience,
    data: string | undefined,
    warn: Warn,
  ): Promise<NativeExperience> {
    const res = await this.conformAttachmentRef(e.photo, data, 'image', 'v1.agenda.photo', warn);
    return { ...e, photo: res.ref, ...(res.data !== undefined ? { photoData: res.data } : {}) };
  }

  private async conformReceipt(
    p: NativePayment,
    data: string | undefined,
    warn: Warn,
  ): Promise<NativePayment> {
    const res = await this.conformAttachmentRef(
      p.receipt,
      data,
      'receipt',
      'v1.finance.receipt',
      warn,
    );
    return { ...p, receipt: res.ref, ...(res.data !== undefined ? { receiptData: res.data } : {}) };
  }

  private async conformBookingReceipt(
    item: NativeBookingItem,
    data: string | undefined,
    warn: Warn,
  ): Promise<NativeBookingItem> {
    if (!item.receipt && data === undefined) return item;
    const res = await this.conformAttachmentRef(
      item.receipt ?? null,
      data,
      'receipt',
      'v1.bookings.receipt',
      warn,
    );
    return {
      ...item,
      receipt: res.ref,
      ...(res.data !== undefined ? { receiptData: res.data } : {}),
    };
  }

  async apply(changes: TripChanges): Promise<void> {
    const at = this.clock.now();
    const domains = changes.put.map((t) => ({ portable: t, ...toDomain(t, at, []) }));
    const putIds = new Set(domains.map((d) => d.trip.id as string));
    // Los blobs se leen antes de abrir la transacción y antes de que DeleteTrip borre `files`.
    const photos = new Map<string, readonly KeyedAttachmentToStore[]>();
    const bookingReceipts = new Map<string, readonly KeyedAttachmentToStore[]>();
    const receipts = new Map<string, readonly KeyedAttachmentToStore[]>();
    const covers = new Map<string, FileToRestore>();
    for (const d of domains) {
      photos.set(d.trip.id, await this.photosOf(d.portable));
      bookingReceipts.set(d.trip.id, await this.bookingReceiptsOf(d.portable));
      receipts.set(d.trip.id, await this.receiptsOf(d.portable));
      const cover = await this.coverOf(d.portable);
      if (cover) covers.set(d.trip.id, cover);
    }
    const restoredMigrations = new Set(
      domains.flatMap((d) => {
        const ids: string[] = [];
        const agendaId = d.portable.v1?.agenda?.legacyImport?.id;
        const paymentsId = d.portable.v1?.finance?.paymentsMigration?.id;
        if (agendaId) ids.push(agendaId);
        if (paymentsId) ids.push(paymentsId);
        return ids;
      }),
    );
    await this.tx.run(async () => {
      const existing = (await this.listTrips.execute()).map((t) => t.id as string);
      const existingSet = new Set(existing);
      // Reemplazar = borrar + importar (control optimista: ImportTrip exige versión 1 y que no exista).
      const toDelete = new Set([
        ...(changes.replaceAll ? existing : changes.delete.filter((id) => existingSet.has(id))),
        ...[...putIds].filter((id) => existingSet.has(id)),
      ]);
      for (const id of toDelete) {
        const deleted = await this.deleteTrip.execute(id as Parameters<DeleteTrip['execute']>[0]);
        if (!deleted.ok) throw new TripReplaceError(deleted.error.code);
      }
      for (const d of domains) {
        // La portada (M2) se guarda después de los borrados (que vacían `files` del viaje) y antes del
        // viaje, que guarda su `FileRef`.
        const coverFile = covers.get(d.trip.id);
        const cover = coverFile ? await this.files.put({ ...coverFile, tripId: d.trip.id }) : null;
        await this.importTrip.execute(
          cover ? { ...d.trip, definition: { ...d.trip.definition, cover } } : d.trip,
        );
        await this.importPlan.execute(d.plan);
        const v1 = d.portable.v1;
        // Lo consumido vuelve al payload solo con su marca (adenda S05/S06 de ADR-005): nunca se reconsume.
        const pending: PendingTripPayload = {
          ...d.pending,
          ...joinConsumed(
            d.pending.booking,
            d.pending.agenda,
            d.portable.legacyConsumed,
            consumedParts(v1),
          ),
        };
        if (pendingHasContent(pending)) {
          await this.tables.legacyPayloads.put(toPayloadRecord(pending, at));
        }
        if (v1?.bookings) {
          await this.restoreBookings.execute(
            d.trip.id,
            await this.withStoredBookingReceipts(
              d.trip.id,
              v1.bookings,
              bookingReceipts.get(d.trip.id) ?? [],
            ),
          );
        }
        if (v1?.agenda) {
          await this.restoreAgenda.execute(
            d.trip.id,
            await this.withStoredPhotos(d.trip.id, v1.agenda, photos.get(d.trip.id) ?? []),
          );
        }
        if (v1?.finance) {
          await this.restoreFinance.execute(
            d.trip.id,
            await this.withStoredReceipts(d.trip.id, v1.finance, receipts.get(d.trip.id) ?? []),
          );
        }
      }
      const revoke = (changes.revokeMigrations ?? []).filter((id) => !restoredMigrations.has(id));
      if (revoke.length) await this.tables.migrations.bulkDelete(revoke);
      if (changes.restoreProfile) await this.restoreProfile.execute(changes.restoreProfile);
    });
  }

  /** Blob de la portada (M2): incrustado (D-46) o el del dispositivo (restaurar). */
  private async coverOf(trip: PortableTrip): Promise<FileToRestore | null> {
    const ref = trip.v1?.cover;
    if (!ref) return null;
    const mimeType = ref.mimeType as FileMimeType;
    const fileId = ref.fileId as FileId;
    const data = trip.v1?.coverData;
    const blob = data ? dataUrlToBlob(data, mimeType) : await this.files.get(fileId);
    // `conform` ya comprobó que se puede leer: si ahora no, se aborta antes de escribir nada, en vez de
    // importar sin portada y fallar después en la verificación.
    if (!blob) throw new Error('La portada conformada ya no se puede leer');
    return { fileId, mimeType, blob };
  }

  private async readAttachmentBlob(
    ref: NativeFileRef | null,
    embeddedData: string | undefined,
  ): Promise<FileToRestore | null> {
    if (!ref) return null;
    const mimeType = ref.mimeType as FileMimeType;
    const fileId = ref.fileId as FileId;
    const blob = embeddedData
      ? dataUrlToBlob(embeddedData, mimeType)
      : await this.files.get(fileId);
    return blob ? { fileId, mimeType, blob } : null;
  }

  /** Blobs de las fotos de la sección nativa: incrustados (D-46) o los del dispositivo (restaurar). */
  private async photosOf(trip: PortableTrip): Promise<readonly KeyedAttachmentToStore[]> {
    const out: KeyedAttachmentToStore[] = [];
    for (const e of trip.v1?.agenda?.experiences ?? []) {
      const file = await this.readAttachmentBlob(e.photo, e.photoData);
      if (file) out.push({ key: e.itemKey, file });
    }
    return out;
  }

  /** Blobs de los comprobantes de partidas de reservas/gastos (D-46). */
  private async bookingReceiptsOf(trip: PortableTrip): Promise<readonly KeyedAttachmentToStore[]> {
    const out: KeyedAttachmentToStore[] = [];
    for (const item of trip.v1?.bookings?.items ?? []) {
      const file = await this.readAttachmentBlob(item.receipt ?? null, item.receiptData);
      if (file) out.push({ key: item.id, file });
    }
    return out;
  }

  /** Blobs de los recibos de la sección nativa: incrustados (D-46) o los del dispositivo (restaurar). */
  private async receiptsOf(trip: PortableTrip): Promise<readonly KeyedAttachmentToStore[]> {
    const out: KeyedAttachmentToStore[] = [];
    for (const p of trip.v1?.finance?.payments ?? []) {
      const file = await this.readAttachmentBlob(p.receipt, p.receiptData);
      if (file) out.push({ key: p.id, file });
    }
    return out;
  }

  /** Guarda las fotos en `FileStorage` (dentro de la transacción) y deja las referencias resultantes. */
  private async withStoredPhotos(
    tripId: TripId,
    agenda: NativeAgenda,
    photos: readonly KeyedAttachmentToStore[],
  ): Promise<NativeAgenda> {
    const stored = new Map<string, NativeExperience['photo']>();
    for (const photo of photos) {
      stored.set(photo.key, await this.files.put({ ...photo.file, tripId }));
    }
    return {
      ...agenda,
      experiences: agenda.experiences.map((e) => {
        const { photoData: _data, ...rest } = e;
        void _data;
        return { ...rest, photo: e.photo ? (stored.get(e.itemKey) ?? null) : null };
      }),
    };
  }

  /** Guarda los comprobantes de reservas/gastos en `FileStorage` dentro de la transacción. */
  private async withStoredBookingReceipts(
    tripId: TripId,
    bookings: NativeBookings,
    receipts: readonly KeyedAttachmentToStore[],
  ): Promise<NativeBookings> {
    if (
      receipts.length === 0 &&
      !bookings.items.some((i) => i.receiptData !== undefined || Boolean(i.receipt))
    ) {
      return bookings;
    }
    const stored = new Map<string, NonNullable<NativeBookingItem['receipt']>>();
    for (const receipt of receipts) {
      stored.set(receipt.key, await this.files.put({ ...receipt.file, tripId }));
    }
    return {
      ...bookings,
      items: bookings.items.map((item) => {
        const { receiptData: _data, ...rest } = item;
        void _data;
        if (item.receipt === undefined) return rest;
        return { ...rest, receipt: item.receipt ? (stored.get(item.id) ?? null) : null };
      }),
    };
  }

  /** Guarda los recibos en `FileStorage` (dentro de la transacción) y deja las referencias resultantes. */
  private async withStoredReceipts(
    tripId: TripId,
    finance: NativeFinance,
    receipts: readonly KeyedAttachmentToStore[],
  ): Promise<NativeFinance> {
    const stored = new Map<string, NativePayment['receipt']>();
    for (const receipt of receipts) {
      stored.set(receipt.key, await this.files.put({ ...receipt.file, tripId }));
    }
    return {
      ...finance,
      payments: finance.payments.map((p) => {
        const { receiptData: _data, ...rest } = p;
        void _data;
        return { ...rest, receipt: p.receipt ? (stored.get(p.id) ?? null) : null };
      }),
    };
  }
}

/**
 * Viaje exportado (adenda S05/S06 de ADR-005): el payload solo con lo no consumido, las secciones
 * nativas y, con `complete`, el original consumido (inerte) para que restaurar no pierda nada.
 */
function withNative(
  trip: PortableTrip,
  v1: NativeSections | null,
  activity: ExportedActivity,
): PortableTrip {
  const split = splitConsumed(trip.booking, trip.agenda, consumedParts(v1 ?? undefined));
  const keepConsumed =
    activity === 'complete' &&
    Boolean(
      split.consumed.booking ||
      split.consumed.agenda ||
      split.consumed.payments ||
      split.consumed.fund,
    );
  return {
    ...trip,
    booking: split.booking,
    agenda: split.agenda,
    ...(v1 ? { v1 } : {}),
    ...(keepConsumed ? { legacyConsumed: split.consumed } : {}),
  };
}

/**
 * Forma canónica de un viaje importado: si la sección nativa trae la marca de una parte, lo que llegue
 * de esa parte en el payload pasa a `legacyConsumed` (no se consume de nuevo ni se cuenta dos veces).
 * Sin marca, el `legacyConsumed` de esa parte se descarta.
 */
function canonical(
  core: PortableTrip,
  v1: NativeSections | null,
  incoming: ConsumedLegacy | undefined,
): PortableTrip {
  const parts = consumedParts(v1 ?? undefined);
  const split = splitConsumed(core.booking, core.agenda, parts);
  const booking = parts.booking ? (incoming?.booking ?? split.consumed.booking) : undefined;
  const agenda = parts.agenda ? (incoming?.agenda ?? split.consumed.agenda) : undefined;
  const payments = parts.payments ? (incoming?.payments ?? split.consumed.payments) : undefined;
  const fund = parts.fund ? (incoming?.fund ?? split.consumed.fund) : undefined;
  const consumed: ConsumedLegacy = {
    ...(booking ? { booking } : {}),
    ...(agenda ? { agenda } : {}),
    ...(payments ? { payments } : {}),
    ...(fund ? { fund } : {}),
  };
  return {
    ...core,
    booking: split.booking,
    agenda: split.agenda,
    ...(v1 ? { v1 } : {}),
    ...(booking || agenda || payments || fund ? { legacyConsumed: consumed } : {}),
  };
}
