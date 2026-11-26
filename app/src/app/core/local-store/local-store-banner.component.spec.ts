import { TestBed } from '@angular/core/testing';
import { LocalStoreStatus } from '@/shared/kernel/application/local-store-status';
import { ManualLocalStoreStatus } from '@/shared/kernel/testing/manual-local-store-status';
import { LocalStoreBannerComponent } from './local-store-banner.component';

describe('LocalStoreBannerComponent (O4)', () => {
  function setup() {
    const status = new ManualLocalStoreStatus();
    TestBed.configureTestingModule({
      providers: [{ provide: LocalStoreStatus, useValue: status }],
    });
    const fixture = TestBed.createComponent(LocalStoreBannerComponent);
    fixture.detectChanges();
    return { fixture, status, el: fixture.nativeElement as HTMLElement };
  }

  it('no muestra nada mientras el almacén está bien', () => {
    const { el } = setup();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('avisa de que hay que recargar cuando otra pestaña actualizó el esquema', () => {
    const { fixture, status, el } = setup();
    status.emit('outdated');
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Recarga esta página');
    expect(el.querySelector('button')?.textContent).toContain('Recargar');
  });

  it('avisa de que otra pestaña bloquea la actualización', () => {
    const { fixture, status, el } = setup();
    status.emit('blocked');
    fixture.detectChanges();
    expect(el.textContent).toContain('versión anterior');
  });

  it('se da de baja al destruirse', () => {
    const { fixture, status } = setup();
    fixture.destroy();
    expect(status.listeners.size).toBe(0);
  });
});
