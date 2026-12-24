import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { InvitationGateway, InvitationPreview, InvitationTokenStore } from './access-ports';

/** El código con el que la API dice, sin distinguir, que caducó, se usó, se revocó o no existe. */
export const INVITATION_NOT_VALID = 'INVITATION_NOT_VALID';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type InvitationAnswer =
  /** No hay ninguna en esta pestaña. */
  | { readonly kind: 'none' }
  | { readonly kind: 'open'; readonly preview: InvitationPreview }
  /** Ya está en el viaje: entonces o ahora. */
  | { readonly kind: 'member'; readonly tripId: string; readonly linkPending: boolean }
  | { readonly kind: 'not-valid' }
  /** No se sabe: la invitación se conserva para volver a intentarlo. */
  | { readonly kind: 'failed'; readonly error: DomainError };

/**
 * La invitación que alguien abre desde un enlace (07, §5). El token vive en la pestaña hasta que se acepta,
 * se descarta o la API dice que no vale. Un fallo de red o de sesión no lo borra.
 */
export class ReceivedInvitation {
  constructor(
    private readonly tokens: InvitationTokenStore,
    private readonly gateway: InvitationGateway,
  ) {}

  /** Lo que venía en el enlace sustituye a lo anterior, aunque no tenga forma de token. */
  receive(fragment: string): void {
    this.tokens.write(TOKEN.test(fragment) ? fragment : null);
  }

  waiting(): boolean {
    return this.tokens.read() !== null;
  }

  discard(): void {
    this.tokens.write(null);
  }

  async preview(): Promise<InvitationAnswer> {
    const token = this.tokens.read();
    if (!token) return { kind: 'none' };
    const result = await this.gateway.preview(token);
    if (!result.ok) return this.failed(result.error);
    const { existingTripId } = result.value;
    if (!existingTripId) return { kind: 'open', preview: result.value };
    this.discard();
    return { kind: 'member', tripId: existingTripId, linkPending: false };
  }

  async accept(): Promise<InvitationAnswer> {
    const token = this.tokens.read();
    if (!token) return { kind: 'none' };
    const result = await this.gateway.accept(token);
    if (!result.ok) return this.failed(result.error);
    this.discard();
    return { kind: 'member', ...result.value };
  }

  private failed(error: DomainError): InvitationAnswer {
    if (error.code !== INVITATION_NOT_VALID) return { kind: 'failed', error };
    this.discard();
    return { kind: 'not-valid' };
  }
}
