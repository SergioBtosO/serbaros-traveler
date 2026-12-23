import { AccountSwitch } from '../../application/account-ports';

const CONFIG_URL = '/config/environment.json';
const TIMEOUT_MS = 2000;

/**
 * `accountEnabled` de `/config/environment.json`, que el despliegue escribe según tenga API o no
 * (`deploy/coolify/Dockerfile`). Sin él no se ofrece entrar.
 */
export class FetchAccountSwitch extends AccountSwitch {
  private answer: Promise<boolean | null> | null = null;

  constructor(private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init)) {
    super();
  }

  enabled(): Promise<boolean | null> {
    return (this.answer ??= this.read());
  }

  private async read(): Promise<boolean | null> {
    try {
      const response = await this.fetchFn(CONFIG_URL, {
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) return null;
      const config = (await response.json()) as { readonly accountEnabled?: unknown };
      return config.accountEnabled === true;
    } catch {
      return null;
    }
  }
}
