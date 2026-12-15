import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Currency } from '@/shared/kernel/domain/currency';
import type { MemberId } from '@/shared/kernel/domain/ids';
import {
  ExpenseSplitEditorComponent,
  initialSplitEditorValue,
  resolveSplitEditorValue,
  type SplitEditorMember,
} from './expense-split-editor.component';

const ANA = '00000000-0000-4000-8000-000000000101' as MemberId;
const BRUNO = '00000000-0000-4000-8000-000000000102' as MemberId;

const MEMBERS: readonly SplitEditorMember[] = [
  { id: ANA, name: 'Ana' },
  { id: BRUNO, name: 'Bruno' },
];

@Component({
  imports: [ExpenseSplitEditorComponent],
  template: `
    <tr-expense-split-editor
      [(value)]="value"
      [members]="members"
      [totalMinor]="totalMinor()"
      [currency]="currency()"
      idPrefix="test-split"
    />
  `,
})
class HostComponent {
  readonly value = signal(initialSplitEditorValue([ANA, BRUNO], undefined, 'EUR'));
  readonly members = MEMBERS;
  readonly totalMinor = signal(10_000);
  readonly currency = signal<Currency>('EUR');
}

describe('ExpenseSplitEditorComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(HostComponent);
    const settle = () => fixture.detectChanges();
    settle();
    return { fixture, host: fixture.componentInstance, settle };
  }

  it('cambia entre Igual, Por partes y Por importes pre-rellenando el reparto actual y mostrando el cuadre', async () => {
    const { fixture, host, settle } = await setup();
    const el = fixture.nativeElement as HTMLElement;

    (el.querySelector('[data-testid="test-split-mode-shares"]') as HTMLButtonElement).click();
    settle();
    const shareA = el.querySelector(
      `[data-testid="test-split-share-input-${ANA}"]`,
    ) as HTMLInputElement;
    const shareB = el.querySelector(
      `[data-testid="test-split-share-input-${BRUNO}"]`,
    ) as HTMLInputElement;
    expect(shareA.value).toBe('1');
    expect(shareB.value).toBe('1');

    shareA.value = '3';
    shareA.dispatchEvent(new Event('input'));
    settle();
    expect(el.querySelector('[data-testid="split-shares-total"]')?.textContent).toContain(
      '4 partes',
    );

    // Al pasar a Por importes, pre-rellena el 75 € / 25 € de la proporción 3:1.
    (el.querySelector('[data-testid="test-split-mode-exact"]') as HTMLButtonElement).click();
    settle();
    const exactA = el.querySelector(
      `[data-testid="test-split-exact-input-${ANA}"]`,
    ) as HTMLInputElement;
    const exactB = el.querySelector(
      `[data-testid="test-split-exact-input-${BRUNO}"]`,
    ) as HTMLInputElement;
    expect(exactA.value).toBe('75.00');
    expect(exactB.value).toBe('25.00');
    expect(el.querySelector('[data-testid="split-exact-summary"]')?.textContent).toContain(
      'Cuadra exacto',
    );

    // Descuadre muestra Faltan / Sobran y bloquea resolveSplitEditorValue.
    exactA.value = '60';
    exactA.dispatchEvent(new Event('input'));
    settle();
    expect(el.querySelector('[data-testid="split-exact-summary"]')?.textContent).toContain(
      'Faltan',
    );
    expect(resolveSplitEditorValue(host.value(), MEMBERS, 10_000, 'EUR').ok).toBe(false);

    exactA.value = '80';
    exactA.dispatchEvent(new Event('input'));
    settle();
    expect(el.querySelector('[data-testid="split-exact-summary"]')?.textContent).toContain(
      'Sobran',
    );

    exactA.value = '75';
    exactA.dispatchEvent(new Event('input'));
    settle();
    const resolved = resolveSplitEditorValue(host.value(), MEMBERS, 10_000, 'EUR');
    expect(resolved).toEqual({
      ok: true,
      participantIds: [ANA, BRUNO],
      split: {
        kind: 'exact',
        entries: [
          { memberId: ANA, amountMinor: 7500 },
          { memberId: BRUNO, amountMinor: 2500 },
        ],
      },
    });
  });
});
