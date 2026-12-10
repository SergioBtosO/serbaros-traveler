import { describe, expect, it, vi } from 'vitest';
import {
  ENVIRONMENT_CONFIG_URL,
  FetchDeploymentEnvironment,
} from './fetch-deployment-environment.adapter';

const respond = (status: number, body: unknown): typeof fetch =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('FetchDeploymentEnvironment', () => {
  it.each(['production', 'staging', 'development'] as const)(
    'lee «%s» del archivo',
    async (env) => {
      const fetchFn = respond(200, { environment: env });
      await expect(new FetchDeploymentEnvironment(fetchFn).read()).resolves.toBe(env);
      expect(fetchFn).toHaveBeenCalledWith(
        ENVIRONMENT_CONFIG_URL,
        expect.objectContaining({ cache: 'no-store', credentials: 'omit' }),
      );
    },
  );

  it('sin archivo (404) asume production', async () => {
    await expect(new FetchDeploymentEnvironment(respond(404, {})).read()).resolves.toBe(
      'production',
    );
  });

  it('con un valor desconocido asume production', async () => {
    const fetchFn = respond(200, { environment: 'qa' });
    await expect(new FetchDeploymentEnvironment(fetchFn).read()).resolves.toBe('production');
  });

  it('sin red asume production', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(new FetchDeploymentEnvironment(fetchFn).read()).resolves.toBe('production');
  });
});
