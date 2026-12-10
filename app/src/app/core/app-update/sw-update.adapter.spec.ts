import { TestBed } from '@angular/core/testing';
import { SwUpdate, type UnrecoverableStateEvent, type VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { AppUpdatePort } from './app-update.port';
import { provideAppUpdate } from './app-update.providers';

describe('SwUpdateAdapter (D-57)', () => {
  function setup(isEnabled: boolean) {
    const versionUpdates$ = new Subject<VersionEvent>();
    const unrecoverable$ = new Subject<UnrecoverableStateEvent>();
    const swUpdateMock = {
      isEnabled,
      versionUpdates: versionUpdates$.asObservable(),
      unrecoverable: unrecoverable$.asObservable(),
      activateUpdate: vi.fn(async () => true),
      checkForUpdate: vi.fn(async () => true),
    };

    TestBed.configureTestingModule({
      providers: [provideAppUpdate(), { provide: SwUpdate, useValue: swUpdateMock }],
    });

    const port = TestBed.inject(AppUpdatePort);
    return { port, swUpdateMock, versionUpdates$, unrecoverable$ };
  }

  it('degrada en neutro cuando SwUpdate está deshabilitado', async () => {
    const { port, swUpdateMock } = setup(false);
    expect(port.updateAvailable()).toBe(false);
    expect(port.unrecoverable()).toBe(false);
    await expect(port.activateUpdate()).resolves.toBe(false);
    await expect(port.checkForUpdate()).resolves.toBe(false);
    expect(swUpdateMock.activateUpdate).not.toHaveBeenCalled();
  });

  it('marca updateAvailable al recibir VERSION_READY y activa la actualización', async () => {
    const { port, swUpdateMock, versionUpdates$ } = setup(true);
    expect(port.updateAvailable()).toBe(false);

    versionUpdates$.next({
      type: 'VERSION_DETECTED',
      version: { hash: 'v2' },
    });
    expect(port.updateAvailable()).toBe(false);

    versionUpdates$.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'v1' },
      latestVersion: { hash: 'v2' },
    });
    expect(port.updateAvailable()).toBe(true);

    await expect(port.activateUpdate()).resolves.toBe(true);
    expect(swUpdateMock.activateUpdate).toHaveBeenCalledOnce();
  });

  it('marca unrecoverable si falla la instalación', () => {
    const { port, versionUpdates$ } = setup(true);

    versionUpdates$.next({
      type: 'VERSION_INSTALLATION_FAILED',
      version: { hash: 'v2' },
      error: 'network',
    });
    expect(port.unrecoverable()).toBe(true);
  });

  it('marca unrecoverable si llega unrecoverable de SwUpdate', () => {
    const { port, unrecoverable$ } = setup(true);

    unrecoverable$.next({ type: 'UNRECOVERABLE_STATE', reason: 'hash mismatch' });
    expect(port.unrecoverable()).toBe(true);
  });

  it('guarda el hash al activar y evita reaparecer tras recargar con el mismo hash', async () => {
    sessionStorage.removeItem('tr_sw_reloaded_hash');
    const first = setup(true);
    first.versionUpdates$.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'v1' },
      latestVersion: { hash: 'v2' },
    });
    expect(first.port.updateAvailable()).toBe(true);

    await first.port.activateUpdate();
    expect(sessionStorage.getItem('tr_sw_reloaded_hash')).toBe('v2');

    // Simula nueva instancia tras recargar donde el SW vuelve a emitir el mismo latestVersion
    TestBed.resetTestingModule();
    const second = setup(true);
    second.versionUpdates$.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'v1' },
      latestVersion: { hash: 'v2' },
    });
    expect(second.port.updateAvailable()).toBe(false);

    // Cuando la versión activa ya coincide con v2 y llega v3, limpia y muestra v3
    second.versionUpdates$.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'v2' },
      latestVersion: { hash: 'v3' },
    });
    expect(sessionStorage.getItem('tr_sw_reloaded_hash')).toBeNull();
    expect(second.port.updateAvailable()).toBe(true);
    sessionStorage.removeItem('tr_sw_reloaded_hash');
  });
});
