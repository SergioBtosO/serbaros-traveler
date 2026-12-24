import { SessionInvitationTokenStore } from './session-invitation-token-store';

describe('SessionInvitationTokenStore', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('sobrevive a salir de la página y se borra del todo', () => {
    new SessionInvitationTokenStore().write('uno');
    const back = new SessionInvitationTokenStore();
    expect(back.read()).toBe('uno');
    back.write(null);
    expect(back.read()).toBeNull();
    expect(sessionStorage).toHaveLength(0);
  });

  it('si el navegador no deja guardar, dura lo que la página', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const store = new SessionInvitationTokenStore();
    store.write('uno');
    expect(store.read()).toBe('uno');
  });
});
