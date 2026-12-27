const CONFIG_URL = '/config/environment.json';
const TIMEOUT_MS = 2000;

/**
 * Lee un interruptor de `/config/environment.json`, que escribe el despliegue
 * (`deploy/coolify/Dockerfile`). Si falta en el archivo está apagado; `null` si no se pudo leer. Se
 * pregunta una vez por carga de la app.
 */
export class EnvironmentFlag {
  private answer: Promise<boolean | null> | null = null;

  constructor(
    private readonly name: string,
    private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init),
  ) {}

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
      const config = (await response.json()) as Readonly<Record<string, unknown>>;
      return config[this.name] === true;
    } catch {
      return null;
    }
  }
}
