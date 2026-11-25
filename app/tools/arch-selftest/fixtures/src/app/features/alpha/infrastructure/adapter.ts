import { AlphaPort } from '../application/port';
export class AlphaAdapter extends AlphaPort {
  read(): string | null {
    return null;
  }
}
