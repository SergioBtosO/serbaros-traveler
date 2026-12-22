import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { MemberId } from '@/shared/kernel/domain/ids';
import type { FinanceMember } from '../application/finance-ports';
import type { QuickExpenseInput } from '../application/expense-recorder';
import { BalanceStore } from './balance.store';
import { QuickExpenseDialogComponent } from './quick-expense-dialog.component';

const ANA = '00000000-0000-4000-8000-000000000101' as MemberId;
const LUIS = '00000000-0000-4000-8000-000000000102' as MemberId;
const BAJA = '00000000-0000-4000-8000-000000000103' as MemberId;

const MEMBERS: readonly FinanceMember[] = [
  { id: ANA, name: 'Ana', status: 'confirmed', color: '#22d3ee' },
  { id: LUIS, name: 'Luis', status: 'confirmed', color: '#fbbf24' },
  { id: BAJA, name: 'Baja', status: 'inactive', color: '#94a3b8' },
];

@Component({
  imports: [QuickExpenseDialogComponent],
  template: `
    <tr-quick-expense-dialog
      [(visible)]="visible"
      [members]="members"
      [displayCurrency]="currency"
      [routeApproved]="approved()"
    />
  `,
})
class HostComponent {
  readonly visible = signal(true);
  readonly approved = signal(false);
  readonly members = MEMBERS;
  readonly currency: Currency = 'EUR';
}

describe('QuickExpenseDialogComponent', () => {
  afterEach(() => document.querySelectorAll('cdk-overlay-container').forEach((n) => n.remove()));

  async function setup(approved = false) {
    const calls: Omit<QuickExpenseInput, 'tripId'>[] = [];
    const storeStub = {
      busy: signal(false),
      registerQuickExpense: vi.fn(async (input: Omit<QuickExpenseInput, 'tripId'>) => {
        calls.push(input);
        return null;
      }),
    };

    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [{ provide: BalanceStore, useValue: storeStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.approved.set(approved);
    const settle = async () => {
      for (let i = 0; i < 6; i++) {
        fixture.detectChanges();
        await new Promise((r) => setTimeout(r, 0));
        await fixture.whenStable();
      }
    };
    await settle();
    return { fixture, host: fixture.componentInstance, calls, storeStub, settle };
  }

  it('muestra aviso de borrador solo cuando Reservas no está aprobada y oculta integrantes de baja', async () => {
    const { host, settle } = await setup(false);
    expect(document.querySelector('[data-testid="quick-expense-draft-notice"]')).not.toBeNull();
    expect(document.body.textContent).not.toContain('Baja');

    host.approved.set(true);
    await settle();
    expect(document.querySelector('[data-testid="quick-expense-draft-notice"]')).toBeNull();
  });

  it('valida concepto obligatorio e importe mayor que 0 sin llamar a registerQuickExpense', async () => {
    const { storeStub, settle } = await setup(true);
    const submit = document.querySelector(
      '[data-testid="quick-expense-submit"]',
    ) as HTMLButtonElement;

    submit.click();
    await settle();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'El concepto es obligatorio.',
    );
    expect(storeStub.registerQuickExpense).not.toHaveBeenCalled();

    const title = document.querySelector('#quick-expense-title') as HTMLInputElement;
    title.value = 'Cena tapas';
    title.dispatchEvent(new Event('input'));
    const amount = document.querySelector('#quick-expense-amount') as HTMLInputElement;
    amount.value = '0';
    amount.dispatchEvent(new Event('input'));
    await settle();

    submit.click();
    await settle();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'El importe debe ser mayor que 0.',
    );
    expect(storeStub.registerQuickExpense).not.toHaveBeenCalled();
  });

  it('envía gasto rápido con Fondo común, categoría, comprobante y limpia al reabrir', async () => {
    const { host, calls, settle } = await setup(false);

    const title = document.querySelector('#quick-expense-title') as HTMLInputElement;
    title.value = 'Entradas';
    title.dispatchEvent(new Event('input'));

    const amount = document.querySelector('#quick-expense-amount') as HTMLInputElement;
    amount.value = '40';
    amount.dispatchEvent(new Event('input'));

    const payer = document.querySelector('#quick-expense-payer') as HTMLSelectElement;
    payer.value = '__fund__';
    payer.dispatchEvent(new Event('change'));

    const category = document.querySelector('#quick-expense-category') as HTMLSelectElement;
    category.value = 'activities';
    category.dispatchEvent(new Event('change'));

    const receipt = document.querySelector('#quick-expense-receipt') as HTMLInputElement;
    const png = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      'ticket.png',
      {
        type: 'image/png',
      },
    );
    Object.defineProperty(receipt, 'files', { value: [png], configurable: true });
    receipt.dispatchEvent(new Event('change'));
    await settle();

    expect(
      document.querySelector('[data-testid="quick-expense-share-hint"]')?.textContent,
    ).toContain('20,00');

    (document.querySelector('[data-testid="quick-expense-submit"]') as HTMLButtonElement).click();
    await settle();

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      category: 'activities',
      title: 'Entradas',
      amount: { amountMinor: 4000, currency: 'EUR' },
      payer: { kind: 'fund' },
      participantIds: [ANA, LUIS],
    });
    expect(calls[0]!.receipt?.name).toBe('ticket.png');
    expect(host.visible()).toBe(false);

    host.visible.set(true);
    await settle();
    expect((document.querySelector('#quick-expense-title') as HTMLInputElement).value).toBe('');
    expect((document.querySelector('#quick-expense-amount') as HTMLInputElement).value).toBe('');
  });

  it('envía gasto rápido repartido por importes exactos y rechaza sumas descuadradas', async () => {
    const { calls, settle } = await setup(true);

    const title = document.querySelector('#quick-expense-title') as HTMLInputElement;
    title.value = 'Cena desigual';
    title.dispatchEvent(new Event('input'));

    const amount = document.querySelector('#quick-expense-amount') as HTMLInputElement;
    amount.value = '100';
    amount.dispatchEvent(new Event('input'));
    await settle();

    (
      document.querySelector('[data-testid="quick-expense-mode-exact"]') as HTMLButtonElement
    ).click();
    await settle();

    const exactA = document.querySelector(
      `[data-testid="quick-expense-exact-input-${ANA}"]`,
    ) as HTMLInputElement;
    exactA.value = '70';
    exactA.dispatchEvent(new Event('input'));
    await settle();

    (document.querySelector('[data-testid="quick-expense-submit"]') as HTMLButtonElement).click();
    await settle();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'La suma de los importes del reparto debe coincidir con el total del gasto.',
    );
    expect(calls).toHaveLength(0);

    const exactB = document.querySelector(
      `[data-testid="quick-expense-exact-input-${LUIS}"]`,
    ) as HTMLInputElement;
    exactB.value = '30';
    exactB.dispatchEvent(new Event('input'));
    await settle();

    (document.querySelector('[data-testid="quick-expense-submit"]') as HTMLButtonElement).click();
    await settle();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.split).toEqual({
      kind: 'exact',
      entries: [
        { memberId: ANA, amountMinor: 7000 },
        { memberId: LUIS, amountMinor: 3000 },
      ],
    });
  });

  it('cambia a modo Ingreso / devolución, adapta etiquetas y envía direction income', async () => {
    const { calls, settle } = await setup(true);

    (
      document.querySelector('[data-testid="quick-expense-dir-income"]') as HTMLButtonElement
    ).click();
    await settle();
    expect(document.body.textContent).toContain('Quién recibió el dinero');
    expect(document.body.textContent).toContain('A quiénes corresponde la devolución');
    expect(document.querySelector('[data-testid="quick-expense-submit"]')?.textContent).toContain(
      'Guardar devolución',
    );

    const title = document.querySelector('#quick-expense-title') as HTMLInputElement;
    title.value = 'Devolución fianza';
    title.dispatchEvent(new Event('input'));

    const amount = document.querySelector('#quick-expense-amount') as HTMLInputElement;
    amount.value = '50';
    amount.dispatchEvent(new Event('input'));
    await settle();

    (document.querySelector('[data-testid="quick-expense-submit"]') as HTMLButtonElement).click();
    await settle();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      direction: 'income',
      title: 'Devolución fianza',
      amount: { amountMinor: 5000, currency: 'EUR' },
    });
  });
});
