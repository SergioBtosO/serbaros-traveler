import { AlphaPort } from '../application/port';
export class FakeAlpha extends AlphaPort {
  read(): string | null {
    return 'x';
  }
}
