import { inject, Injectable } from '@angular/core';
import { DuplicateTrip } from '@/features/trips/public-api';
import type { TripId } from '@/shared/kernel/domain/ids';
import { ok } from '@/shared/kernel/domain/result';
import { DeviceTripCopier } from '../application/upload-ports';

@Injectable()
export class DuplicateDeviceTrip extends DeviceTripCopier {
  private readonly duplicate = inject(DuplicateTrip);

  async copy(tripId: TripId) {
    const copied = await this.duplicate.execute(tripId);
    return copied.ok ? ok(copied.value.id as string) : copied;
  }
}
