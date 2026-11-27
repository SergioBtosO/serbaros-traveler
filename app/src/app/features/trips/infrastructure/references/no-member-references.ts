import { Injectable } from '@angular/core';
import { MemberReferences } from '../../application/member-references';

/**
 * Adaptador provisional de `MemberReferences` (S04): aún no existen Reservas ni Balance, así que
 * ningún integrante tiene partidas, pagos ni aportes. Se sustituye por un ACL sobre bookings y finance
 * en S05–S06.
 */
@Injectable()
export class NoMemberReferences extends MemberReferences {
  async hasReferences(): Promise<boolean> {
    return false;
  }
}
