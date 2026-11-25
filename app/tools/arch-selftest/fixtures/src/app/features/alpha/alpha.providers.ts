import { AlphaPort } from './application/port';
import { AlphaAdapter } from './infrastructure/adapter';
export const provideAlpha = [{ provide: AlphaPort, useClass: AlphaAdapter }];
