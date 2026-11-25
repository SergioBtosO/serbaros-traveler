import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideZard } from '@/shared/core/provider/providezard';
import { ConfirmDialogComponent } from './confirm-dialog.component';

@Component({
  imports: [ConfirmDialogComponent],
  template: `
    <tr-confirm-dialog
      [(visible)]="visible"
      title="¿Borrar?"
      description="Acción irreversible."
      confirmLabel="Borrar"
      (confirmed)="confirmedCount.set(confirmedCount() + 1)"
    />
  `,
})
class HostComponent {
  readonly visible = signal(true);
  readonly confirmedCount = signal(0);
}

describe('ConfirmDialogComponent (D-21, m8)', () => {
  it('cancelar cierra el diálogo sin emitir confirmed', async () => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideZard()],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const cancelBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancelar',
    ) as HTMLButtonElement | undefined;
    expect(cancelBtn).toBeDefined();
    cancelBtn!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.confirmedCount()).toBe(0);
    expect(fixture.componentInstance.visible()).toBe(false);
    fixture.destroy();
  });

  it('confirmar emite confirmed y cierra el diálogo', async () => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideZard()],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const okBtn = document.body.querySelector(
      '[data-testid="confirm-dialog-ok"]',
    ) as HTMLButtonElement | null;
    expect(okBtn).not.toBeNull();
    okBtn!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.confirmedCount()).toBe(1);
    expect(fixture.componentInstance.visible()).toBe(false);
    fixture.destroy();
  });
});
