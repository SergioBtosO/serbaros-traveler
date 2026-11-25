import { SeenNotificationsStore, TripAlertSource } from '../application/notification-ports';
import type { TripAlertInput } from '../domain/notification-policy';

/** Doble de TripAlertSource con viajes fijos. */
export class StaticTripAlertSource extends TripAlertSource {
  constructor(private readonly trips: readonly TripAlertInput[]) {
    super();
  }

  async list(): Promise<readonly TripAlertInput[]> {
    return this.trips;
  }
}

/** Doble en memoria de SeenNotificationsStore. */
export class InMemorySeenNotificationsStore extends SeenNotificationsStore {
  private keys: Set<string>;

  constructor(initial: readonly string[] = []) {
    super();
    this.keys = new Set(initial);
  }

  async seen(): Promise<ReadonlySet<string>> {
    return new Set(this.keys);
  }

  async markSeen(pendingKeys: readonly string[]): Promise<void> {
    this.keys = new Set(pendingKeys);
  }
}
