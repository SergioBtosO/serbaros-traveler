import type { TravelerProfileId } from '@/shared/kernel/domain/ids';

/**
 * Puerto ACL (RN-65): propaga el nuevo nombre del Viajero a los `Member` con su
 * `travelerProfileId` en todos los viajes.
 * Adaptador V1: `TripsLinkedMemberRenamer` (`profile/infrastructure/acl`), sobre `trips/public-api.ts`.
 */
export abstract class LinkedMemberRenamer {
  abstract renameForProfile(profileId: TravelerProfileId, name: string): Promise<void>;
}

/** Implementación vacía para tests unitarios o contextos sin trips cargado. */
export class NoopLinkedMemberRenamer extends LinkedMemberRenamer {
  async renameForProfile(): Promise<void> {
    // sin viajes cargados
  }
}
