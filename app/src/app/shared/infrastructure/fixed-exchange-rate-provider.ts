import { Injectable } from '@angular/core';
import { ExchangeRateProvider } from '@/shared/kernel/application/exchange-rate-provider';
import { LEGACY_2026_11, type ExchangeRateTable } from '@/shared/kernel/domain/exchange-rates';

/**
 * ExchangeRateProvider provisional del arranque de S06: todos los viajes usan la tabla fija
 * `legacy-2026-11` (paridad, ADR-018). La fase 2 lo sustituye por el adaptador de finance que lee las
 * tasas propias del viaje (D-48) y cae en esta tabla si no hay.
 */
@Injectable()
export class FixedExchangeRateProvider extends ExchangeRateProvider {
  forTrip(): Promise<ExchangeRateTable> {
    return Promise.resolve(LEGACY_2026_11);
  }
}
