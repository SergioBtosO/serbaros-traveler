import { inject, Injectable } from '@angular/core';
import { BUNDLE_PARTS, type BundlePart } from '@/shared/infrastructure/http/bundle-part';
import type { Schemas } from '@/shared/infrastructure/http/traveler-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { FileStorage } from '@/shared/kernel/application/file-storage';
import type { FileId } from '@/shared/kernel/domain/ids';
import {
  UploadSource,
  type AttachmentGateway,
  type UploadSnapshot,
} from '../../application/upload-ports';
import type { UploadAttachment } from '../../domain/upload-attachments';

/** Junta lo que pone cada feature en un `TripBundle v1`. */
@Injectable()
export class DeviceUploadSource extends UploadSource {
  private readonly parts = inject(BUNDLE_PARTS);
  private readonly storage = inject(FileStorage);

  async file(
    { purpose, fileId }: UploadAttachment,
    gateway: Pick<AttachmentGateway, 'clean'>,
  ): Promise<Blob | null> {
    const original = await this.storage.get(fileId as FileId).catch(() => null);
    return original && gateway.clean(purpose, original);
  }

  async read(tripId: TripId): Promise<UploadSnapshot | null> {
    const parts: BundlePart[] = [];
    // De uno en uno: la agenda guarda lo que consume de la versión anterior.
    for (const reader of this.parts) {
      const part = await reader.read(tripId);
      if (!part) return null;
      parts.push(part);
    }
    const data = Object.assign({}, ...parts.map((part) => part.data)) as Schemas['TripBundle'];
    const legacyGroups = parts.flatMap((part) => part.legacyGroups ?? []);
    const bundle: Schemas['TripBundle'] = {
      ...data,
      formatVersion: 1,
      ...(data.trip
        ? { trip: { ...data.trip, groups: [...data.trip.groups, ...legacyGroups] } }
        : {}),
      files: [],
    };
    const netBalances = parts.flatMap((part) => part.netBalances ?? []);
    const sum = (of: (part: BundlePart) => number) =>
      parts.reduce((total, part) => total + of(part), 0);
    return {
      bundle,
      netBalances,
      unreadable: sum((part) => part.unreadable),
      attachments: parts.flatMap((part) =>
        part.attachments.map(({ purpose, owner, file, name }) => ({
          purpose,
          owner,
          fileId: file.fileId,
          name,
        })),
      ),
      myMemberId: parts.find((part) => part.myMemberId)?.myMemberId ?? null,
    };
  }
}
