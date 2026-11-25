import { Injectable, inject } from '@angular/core';
import { TravelerDb, type ProfileRecord } from '@/shared/infrastructure/db/traveler-db';
import { isUuid } from '@/shared/kernel/domain/id';
import { parseInstant } from '@/shared/kernel/domain/time';
import { TravelerProfileRepository } from '../../application/traveler-profile-repository';
import {
  parseTravelerName,
  type TravelerId,
  type TravelerProfile,
} from '../../domain/traveler-profile';

const KEY = 'current' as const;

/** Adaptador Dexie del perfil (ADR-009). Valida lo que lee: un registro corrupto se trata como ausente. */
@Injectable()
export class DexieTravelerProfileRepository extends TravelerProfileRepository {
  private readonly db = inject(TravelerDb);

  async get(): Promise<TravelerProfile | null> {
    const record = await this.db.profile.get(KEY);
    return record ? toProfile(record) : null;
  }

  async save(profile: TravelerProfile): Promise<void> {
    await this.db.profile.put(toRecord(profile));
  }

  async delete(): Promise<void> {
    await this.db.profile.delete(KEY);
  }
}

function toRecord(profile: TravelerProfile): ProfileRecord {
  return {
    key: KEY,
    id: profile.id,
    name: profile.name,
    createdAt: profile.createdAt,
    seenNotifications: [...profile.seenNotifications],
  };
}

function toProfile(record: ProfileRecord): TravelerProfile | null {
  const name = parseTravelerName(String(record.name ?? ''));
  const createdAt = parseInstant(String(record.createdAt ?? ''));
  if (!isUuid(String(record.id ?? '')) || !name.ok || !createdAt) return null;
  const seen: readonly unknown[] = Array.isArray(record.seenNotifications)
    ? record.seenNotifications
    : [];
  return {
    id: record.id as TravelerId,
    name: name.value,
    createdAt,
    seenNotifications: seen.filter((key): key is string => typeof key === 'string'),
  };
}
