import type { TravelerProfileId } from '@/shared/kernel/domain/ids';

/** Lo que trips necesita del Viajero del dispositivo (hexagonal §4: ACL `CurrentTravelerReader`). */
export interface CurrentTraveler {
  readonly id: TravelerProfileId;
  readonly name: string;
}

/** Puerto ACL hacia profile. Adaptador: ProfileCurrentTravelerReader (trips/infrastructure). */
export abstract class CurrentTravelerReader {
  abstract current(): Promise<CurrentTraveler | null>;
}
