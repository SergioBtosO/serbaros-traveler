/**
 * Lo que las reglas de la subida miran del viaje. El formato completo (`TripBundle v1`) es del contrato de
 * la API y no entra en el dominio: aquí solo está lo que hace falta para revisarlo.
 */
interface Named {
  readonly id: string;
  readonly name: string;
}
interface Rate {
  readonly from: string;
  readonly to: string;
}
interface Amount {
  readonly amountMinor: number;
  readonly currency: string;
}

export interface UploadFile {
  readonly fileId: string;
  readonly purpose: 'cover' | 'experience-photo' | 'booking-receipt' | 'payment-receipt';
  readonly mimeType: string;
  readonly sizeBytes: number;
}
interface WithReceipt {
  readonly id: string;
  readonly receiptFileId: string | null;
  readonly receiptName: string;
}

export interface UploadItem extends WithReceipt {
  readonly title: string;
  readonly cost: Amount;
  readonly payer: { readonly kind: string; readonly memberId?: string };
  readonly participants: { readonly mode: string; readonly memberIds: readonly string[] };
  readonly split: { readonly kind: string };
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly appliedRate: Rate | null;
  readonly location: string;
  readonly code: string;
  readonly notes: string;
}

interface UploadContribution {
  readonly memberId: string;
  readonly method: string;
  readonly notes: string;
}

export interface UploadBundle {
  readonly trip: {
    readonly id: string;
    readonly coverFileId: string | null;
    readonly definition: {
      readonly title: string;
      readonly startDate: string | null;
      readonly endDate: string | null;
    };
    readonly members: readonly (Named & {
      readonly status: string;
      readonly itinerary: { readonly returnTo: string };
    })[];
    readonly origins: readonly (Named & { readonly countryName: string })[];
    readonly groups: readonly (Named & { readonly memberIds: readonly string[] })[];
  };
  readonly personalData: readonly {
    readonly memberId: string;
    readonly data: Readonly<Record<string, string | null>>;
  }[];
  readonly plan: {
    readonly routes: readonly (Named & {
      readonly stops: readonly {
        readonly nights: number;
        readonly place: { readonly name: string };
      }[];
    })[];
    readonly paintedCountries: readonly unknown[];
  };
  readonly bookingGate: {
    readonly checklist: readonly { readonly id: string; readonly text: string }[];
  };
  readonly bookingItems: readonly UploadItem[];
  readonly agendaEntries: readonly {
    readonly title: string;
    readonly location: string;
    readonly notes: string;
  }[];
  readonly experiences: readonly {
    readonly itemKey: string;
    readonly review: string;
    readonly photoFileId: string | null;
  }[];
  readonly payments: readonly (WithReceipt & {
    readonly from: string;
    readonly to: string;
    readonly date: string;
    readonly notes: string;
  })[];
  readonly files: readonly UploadFile[];
  readonly commonFund: {
    readonly contributions: readonly UploadContribution[];
    readonly legacyOrphans?: { readonly count: number; readonly amountEur: Amount };
  } | null;
}
