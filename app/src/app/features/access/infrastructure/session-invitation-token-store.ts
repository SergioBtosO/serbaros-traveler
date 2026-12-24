import { InvitationTokenStore } from '../application/access-ports';

const KEY = 'traveler_invitation';

/**
 * Token de invitación en `sessionStorage` (07, §5): entrar con la cuenta sale de la página y se perdería.
 * Es de esta pestaña y se borra con ella; en IndexedDB quedaría guardado un secreto. Es la única excepción
 * a DR-13 para esta global. Si el navegador no lo permite, dura lo que la página.
 */
export class SessionInvitationTokenStore extends InvitationTokenStore {
  private memory: string | null = null;

  read(): string | null {
    try {
      return sessionStorage.getItem(KEY) ?? this.memory;
    } catch {
      return this.memory;
    }
  }

  write(token: string | null): void {
    this.memory = token;
    try {
      if (token) sessionStorage.setItem(KEY, token);
      else sessionStorage.removeItem(KEY);
    } catch {
      // Sin almacenamiento: queda en memoria.
    }
  }
}
