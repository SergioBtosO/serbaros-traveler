/**
 * Secciones nativas de V1 del respaldo v6 (ADR-005, adenda S05). Son los registros que exportan las
 * propias features (bookings y agenda, por su `public-api.ts`); data-portability solo conoce lo que
 * necesita para quitar datos sensibles o adjuntos, contar y remapear ids. `data` lo valida su feature.
 */
export interface NativeRecordDates {
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface NativeBookingGate extends NativeRecordDates {
  readonly data: Readonly<Record<string, unknown>>;
}

export interface NativeBookingItem extends NativeRecordDates {
  readonly id: string;
  readonly sourceKey: string | null;
  readonly legacyId: string | null;
  /** Localizador (ADR-007): se vacía sin «incluir datos personales». */
  readonly code: string;
  /** Referencia al blob del comprobante en `FileStorage` (nunca el blob, D-27). */
  readonly receipt?: NativeFileRef | null;
  /** D-46: con «incluir adjuntos», el comprobante incrustado como data URL. */
  readonly receiptData?: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface NativeBookings {
  readonly schema: number;
  readonly gate: NativeBookingGate | null;
  readonly items: readonly NativeBookingItem[];
}

export interface NativeFileRef {
  readonly fileId: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export interface NativeAgendaEntry extends NativeRecordDates {
  readonly id: string;
  readonly date: string;
  readonly legacyId: string | null;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface NativeExperience extends NativeRecordDates {
  readonly itemKey: string;
  /** Referencia al blob de `FileStorage` (nunca el blob, D-27). */
  readonly photo: NativeFileRef | null;
  /** D-46: con «incluir adjuntos», la foto incrustada como data URL. */
  readonly photoData?: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface NativeAgendaMigration {
  readonly id: string;
  readonly appliedAt: string;
  readonly checksum: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly idMap: Readonly<Record<string, string>>;
}

export interface NativeAgenda {
  readonly schema: number;
  readonly entries: readonly NativeAgendaEntry[];
  readonly experiences: readonly NativeExperience[];
  /** Marca de «payload de agenda consumido» (`MigrationRecord` `localStorage#agenda-v1`). */
  readonly legacyImport: NativeAgendaMigration | null;
}

export interface NativePayment extends NativeRecordDates {
  readonly id: string;
  readonly legacyId: string | null;
  /** Referencia al blob de `FileStorage` (nunca el blob, D-27). */
  readonly receipt: NativeFileRef | null;
  /** D-46: con «incluir adjuntos», el recibo incrustado como data URL. */
  readonly receiptData?: string;
  readonly data: Readonly<Record<string, unknown>>;
}

export interface NativeTripExchangeRates extends NativeRecordDates {
  readonly data: Readonly<Record<string, unknown>>;
}

export interface NativeCommonFund extends NativeRecordDates {
  readonly data: Readonly<Record<string, unknown>>;
}

export interface NativeFinance {
  readonly schema: number;
  readonly payments: readonly NativePayment[];
  readonly exchangeRates: NativeTripExchangeRates | null;
  readonly commonFund: NativeCommonFund | null;
  /** Marca de «pagos legacy consumidos» (`MigrationRecord` `localStorage#finance-payments-v1`). */
  readonly paymentsMigration: NativeAgendaMigration | null;
}

/** `null` = la feature no tiene datos nativos en el viaje. */
export interface NativeSections {
  readonly bookings: NativeBookings | null;
  readonly agenda: NativeAgenda | null;
  /** Ausente en los v6 anteriores a B2 de S06. */
  readonly finance?: NativeFinance | null;
  /**
   * Portada de V1 (`Trip.definition.cover`, M2): la referencia al blob de `FileStorage`. Ausente en los
   * v6 anteriores a S06. Con «incluir adjuntos», además la imagen incrustada en `coverData` (D-46).
   */
  readonly cover?: NativeFileRef | null;
  readonly coverData?: string;
}

/** Recuentos de la sección nativa (se suman a los del viaje en `countTrip`). */
export function countNative(v1: NativeSections | undefined) {
  const bookingItems = v1?.bookings?.items ?? [];
  const experiences = v1?.agenda?.experiences ?? [];
  const payments = v1?.finance?.payments ?? [];
  const contributions = v1?.finance?.commonFund?.data?.['contributions'];
  return {
    bookingItems: bookingItems.length,
    payments: payments.length,
    contributions: Array.isArray(contributions) ? contributions.length : 0,
    agendaEntries: v1?.agenda?.entries.length ?? 0,
    experiences: experiences.length,
    attachments:
      bookingItems.filter((i) => !!i.receipt || !!i.receiptData).length +
      experiences.filter((e) => e.photo !== null || !!e.photoData).length +
      payments.filter((p) => p.receipt !== null || !!p.receiptData).length +
      (v1?.cover || v1?.coverData ? 1 : 0),
  };
}

/** Aplica las opciones de exportación a la sección nativa y cuenta lo excluido. */
export function stripNative(
  v1: NativeSections,
  options: { readonly includePersonalData: boolean; readonly includeAttachments: boolean },
): { v1: NativeSections; codes: number; attachments: number } {
  let codes = 0;
  let attachments = 0;
  const bookings = v1.bookings;
  const agenda = v1.agenda;
  const finance = v1.finance;
  const strippedBookings =
    bookings && (!options.includePersonalData || !options.includeAttachments)
      ? {
          ...bookings,
          items: bookings.items.map((i) => {
            let next: NativeBookingItem = i;
            if (!options.includePersonalData && i.code !== '') {
              codes++;
              next = { ...next, code: '' };
            }
            if (!options.includeAttachments) {
              if (i.receipt || i.receiptData) attachments++;
              const { receiptData: _drop, ...rest } = next;
              void _drop;
              next = { ...rest, ...(i.receipt !== undefined ? { receipt: null } : {}) };
            }
            return next;
          }),
        }
      : bookings;
  const strippedAgenda =
    agenda && !options.includeAttachments
      ? {
          ...agenda,
          experiences: agenda.experiences.map((e) => {
            if (e.photo !== null || e.photoData) attachments++;
            const { photoData: _drop, ...rest } = e;
            void _drop;
            return { ...rest, photo: null };
          }),
        }
      : agenda;
  const strippedFinance =
    finance && !options.includeAttachments
      ? {
          ...finance,
          payments: finance.payments.map((p) => {
            if (p.receipt !== null || p.receiptData) attachments++;
            const { receiptData: _drop, ...rest } = p;
            void _drop;
            return { ...rest, receipt: null };
          }),
        }
      : finance;
  // La portada sigue a la casilla de adjuntos, como las fotos (M2, D-27, D-46).
  const { cover, coverData, finance: _droppedFinance, ...sections } = v1;
  void _droppedFinance;
  let keptCover: Pick<NativeSections, 'cover' | 'coverData'> = {
    ...(cover !== undefined ? { cover } : {}),
    ...(coverData !== undefined ? { coverData } : {}),
  };
  if (!options.includeAttachments) {
    if (cover || coverData) attachments++;
    keptCover = cover !== undefined ? { cover: null } : {};
  }
  return {
    v1: {
      ...sections,
      bookings: strippedBookings,
      agenda: strippedAgenda,
      ...(strippedFinance !== undefined ? { finance: strippedFinance } : {}),
      ...keptCover,
    },
    codes,
    attachments,
  };
}

const UUID_IN_TEXT = /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;

function contributionIds(fund: NativeCommonFund | null | undefined): string[] {
  const raw = fund?.data?.['contributions'];
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c) => {
    const id = (c as { id?: unknown } | null)?.id;
    return typeof id === 'string' ? [id] : [];
  });
}

/**
 * Ids propios de las secciones nativas (partidas, entradas, pagos, aportes, archivos, registros de
 * consumo): los únicos, junto a los del viaje, que `remapUuids` renueva en una copia.
 */
export function nativeIds(
  v1: NativeSections | undefined,
  consumed?: {
    readonly booking?: { readonly items: readonly { readonly id: string }[] };
    readonly agenda?: { readonly entries: readonly { readonly id: string }[] };
    readonly payments?: readonly { readonly id: string }[];
    readonly fund?: { readonly contributions: readonly { readonly id: string }[] };
  },
): Set<string> {
  const ids = [
    ...(v1?.bookings?.items.map((i) => i.id) ?? []),
    ...(v1?.bookings?.items.flatMap((i) => (i.receipt ? [i.receipt.fileId] : [])) ?? []),
    ...(v1?.agenda?.entries.map((e) => e.id) ?? []),
    ...(v1?.agenda?.experiences.flatMap((e) => (e.photo ? [e.photo.fileId] : [])) ?? []),
    ...(v1?.finance?.payments.map((p) => p.id) ?? []),
    ...(v1?.finance?.payments.flatMap((p) => (p.receipt ? [p.receipt.fileId] : [])) ?? []),
    ...(v1?.finance?.paymentsMigration
      ? [v1.finance.paymentsMigration.id, ...Object.keys(v1.finance.paymentsMigration.idMap)]
      : []),
    ...contributionIds(v1?.finance?.commonFund),
    ...(v1?.cover ? [v1.cover.fileId] : []),
    ...(v1?.agenda?.legacyImport ? [v1.agenda.legacyImport.id] : []),
    ...(consumed?.booking?.items.map((i) => i.id) ?? []),
    ...(consumed?.agenda?.entries.map((e) => e.id) ?? []),
    ...(consumed?.payments?.map((p) => p.id) ?? []),
    ...(consumed?.fund?.contributions.map((c) => c.id) ?? []),
  ];
  return new Set(ids.map((id) => id.toLowerCase()));
}

/**
 * Reescribe los UUID de un valor JSON (claves y textos, también dentro de `sourceKey` o `itemKey`)
 * que identifican algo del viaje: los de `known` (ids del viaje ya remapeados) y los de `own` (ids
 * propios de la sección, que reciben uno nuevo de `fresh`, siempre el mismo para el mismo UUID).
 * Cualquier otro UUID (p. ej. dentro de una URL o una nota del usuario) se deja **tal cual**. Lo usa
 * «importar como copia» (ADR-014) con las secciones nativas y el original consumido.
 */
export function remapUuids<T>(
  value: T,
  known: Map<string, string>,
  fresh: () => string,
  own: ReadonlySet<string>,
): T {
  const replace = (text: string) =>
    text.replace(UUID_IN_TEXT, (uuid) => {
      const key = uuid.toLowerCase();
      let next = known.get(key);
      if (!next) {
        if (!own.has(key)) return uuid;
        next = fresh();
        known.set(key, next);
      }
      return next;
    });
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return replace(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [replace(k), walk(x)]));
    }
    return v;
  };
  return walk(value) as T;
}
