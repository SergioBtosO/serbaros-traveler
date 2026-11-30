import { Injectable } from '@angular/core';
import { CopyTripFund, FundMemberReferences } from '../../application/fund-contracts';

/**
 * Stubs del fondo común del arranque de S06. La sesión finance-fondo (TV1-036) los sustituye en
 * `finance-fund.providers.ts` y borra este archivo.
 */

@Injectable()
export class NullFundMemberReferences extends FundMemberReferences {
  hasContributions(): Promise<boolean> {
    return Promise.resolve(false);
  }
}

@Injectable()
export class NullCopyTripFund extends CopyTripFund {
  execute(): Promise<void> {
    return Promise.resolve();
  }
}
