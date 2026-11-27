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

  it('M2: devuelve el foco al botón que la pidió cuando la acción deja de tenerlo deshabilitado', async () => {
    @Component({
      imports: [ConfirmDialogComponent],
      template: `
        <button type="button" data-testid="trigger" [disabled]="busy()" (click)="visible.set(true)">
          Restaurar
        </button>
        <tr-confirm-dialog
          [(visible)]="visible"
          title="¿Restaurar?"
          confirmLabel="Restaurar"
          (confirmed)="busy.set(true)"
        />
      `,
    })
    class BusyHostComponent {
      readonly visible = signal(false);
      readonly busy = signal(false);
    }

    TestBed.configureTestingModule({ imports: [BusyHostComponent], providers: [provideZard()] });
    const fixture = TestBed.createComponent(BusyHostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="trigger"]',
    )!;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();

    // Como en el navegador, el foco pasa al botón de confirmar antes de pulsarlo.
    const ok = document.body.querySelector<HTMLButtonElement>('[data-testid="confirm-dialog-ok"]')!;
    ok.focus();
    ok.click();
    fixture.detectChanges();
    // El diálogo se cierra a los 100 ms con el botón aún deshabilitado: el foco no puede volver.
    await new Promise((resolve) => setTimeout(resolve, 250));
    fixture.detectChanges();
    expect(trigger.disabled).toBe(true);
    expect(document.activeElement).not.toBe(trigger);

    // Al terminar la acción, el botón se habilita y recupera el foco.
    fixture.componentInstance.busy.set(false);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(document.activeElement).toBe(trigger);
    fixture.destroy();
  });
});
