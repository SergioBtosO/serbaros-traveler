import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { APP_RELOAD, AppUpdateBannerComponent } from './app-update-banner.component';
import { AppUpdatePort } from './app-update.port';

describe('AppUpdateBannerComponent (D-57)', () => {
  function setup() {
    const updateAvailable = signal(false);
    const unrecoverable = signal(false);
    const activateUpdate = vi.fn(async () => true);
    const reload = vi.fn();

    const port: AppUpdatePort = {
      updateAvailable: updateAvailable.asReadonly(),
      unrecoverable: unrecoverable.asReadonly(),
      activateUpdate,
      checkForUpdate: async () => false,
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AppUpdatePort, useValue: port },
        { provide: APP_RELOAD, useValue: reload },
      ],
    });

    const fixture = TestBed.createComponent(AppUpdateBannerComponent);
    fixture.detectChanges();
    return {
      fixture,
      updateAvailable,
      unrecoverable,
      activateUpdate,
      reload,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it('no muestra nada mientras no haya actualización', () => {
    const { el } = setup();
    expect(el.textContent?.trim()).toBe('');
  });

  it('muestra el aviso cuando hay una versión nueva y recarga al pulsar «Recargar»', async () => {
    const { fixture, updateAvailable, activateUpdate, reload, el } = setup();
    updateAvailable.set(true);
    fixture.detectChanges();

    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      'Hay una versión nueva disponible',
    );
    const buttons = Array.from(el.querySelectorAll('button'));
    const reloadBtn = buttons.find((b) => b.textContent?.includes('Recargar'));
    expect(reloadBtn).toBeDefined();
    reloadBtn?.click();

    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(activateUpdate).toHaveBeenCalledOnce();
  });

  it('permite posponer el aviso con «Más tarde»', () => {
    const { fixture, updateAvailable, el } = setup();
    updateAvailable.set(true);
    fixture.detectChanges();

    const laterBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Más tarde'),
    );
    laterBtn?.click();
    fixture.detectChanges();

    expect(el.querySelector('[role="status"]')).toBeNull();
  });

  it('muestra alerta crítica cuando el estado es unrecoverable', async () => {
    const { fixture, unrecoverable, reload, el } = setup();
    unrecoverable.set(true);
    fixture.detectChanges();

    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('necesita recargarse');
    el.querySelector('button')?.click();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
  });
});
