import { domainError } from '@/shared/kernel/domain/domain-error';
import { err, ok } from '@/shared/kernel/domain/result';
import { InvitationGateway, InvitationTokenStore, type InvitationPreview } from './access-ports';
import { INVITATION_NOT_VALID, ReceivedInvitation } from './received-invitation';

const TOKEN = 'a'.repeat(43);
const preview: InvitationPreview = {
  tripTitle: 'Oporto',
  invitedBy: 'Ana',
  role: 'viewer',
  expiresAt: '2027-01-01T10:00:00.000Z',
  existingTripId: null,
};

class Tokens extends InvitationTokenStore {
  value: string | null = null;
  read = () => this.value;
  write = (token: string | null) => void (this.value = token);
}
class Gateway extends InvitationGateway {
  preview = vi.fn<InvitationGateway['preview']>(async () => ok(preview));
  accept = vi.fn<InvitationGateway['accept']>(async () => ok({ tripId: 't', linkPending: true }));
}

function setup() {
  const tokens = new Tokens();
  const gateway = new Gateway();
  return { tokens, gateway, invitation: new ReceivedInvitation(tokens, gateway) };
}

describe('ReceivedInvitation', () => {
  it('un fragmento que no es un token no se guarda y descarta el anterior', async () => {
    const { invitation, gateway } = setup();
    invitation.receive(TOKEN);
    expect(invitation.waiting()).toBe(true);
    invitation.receive('seccion');
    expect(invitation.waiting()).toBe(false);
    expect(await invitation.preview()).toEqual({ kind: 'none' });
    expect(gateway.preview).not.toHaveBeenCalled();
  });

  it('ver no la gasta; aceptar la olvida', async () => {
    const { invitation, tokens } = setup();
    invitation.receive(TOKEN);
    expect(await invitation.preview()).toEqual({ kind: 'open', preview });
    expect(tokens.value).toBe(TOKEN);
    expect(await invitation.accept()).toEqual({ kind: 'member', tripId: 't', linkPending: true });
    expect(tokens.value).toBeNull();
  });

  it('quien ya está en el viaje entra sin aceptar nada', async () => {
    const { invitation, gateway, tokens } = setup();
    gateway.preview.mockResolvedValue(ok({ ...preview, existingTripId: 't' }));
    invitation.receive(TOKEN);
    expect(await invitation.preview()).toMatchObject({ kind: 'member', tripId: 't' });
    expect(tokens.value).toBeNull();
    expect(gateway.accept).not.toHaveBeenCalled();
  });

  it('solo la olvida si la API dice que no vale', async () => {
    const { invitation, gateway, tokens } = setup();
    invitation.receive(TOKEN);
    gateway.accept.mockResolvedValue(err(domainError('ACCOUNT_OFFLINE', 'Sin conexión.')));
    expect(await invitation.accept()).toMatchObject({ kind: 'failed' });
    expect(tokens.value).toBe(TOKEN);
    gateway.accept.mockResolvedValue(err(domainError(INVITATION_NOT_VALID, 'No vale.')));
    expect(await invitation.accept()).toEqual({ kind: 'not-valid' });
    expect(tokens.value).toBeNull();
  });
});
