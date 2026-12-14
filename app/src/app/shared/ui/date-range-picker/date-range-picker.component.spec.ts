import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Clock } from '@/shared/kernel/application/clock';
import { FixedClock } from '@/shared/kernel/testing/fixed-clock';
import { DateRangePickerComponent } from './date-range-picker.component';

@Component({
  imports: [DateRangePickerComponent],
  template: `
    <tr-date-range-picker
      [startDate]="start()"
      [endDate]="end()"
      [startError]="startError()"
      [endError]="endError()"
      (startDateChange)="start.set($event)"
      (endDateChange)="end.set($event)"
    />
  `,
})
class HostComponent {
  readonly start = signal('2026-12-15');
  readonly end = signal('2026-12-22');
  readonly startError = signal<string | null>(null);
  readonly endError = signal<string | null>(null);
}

describe('DateRangePickerComponent', () => {
  function createHost() {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [{ provide: Clock, useValue: new FixedClock('2026-12-01T10:00:00.000Z') }],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('muestra el resumen unificado del rango y el número de noches sin abrir el calendario', () => {
    const fixture = createHost();
    const trigger = fixture.nativeElement.querySelector(
      '[data-testid="trip-date-range-trigger"]',
    ) as HTMLButtonElement;

    expect(trigger.textContent).toContain('15 dic');
    expect(trigger.textContent).toContain('22 dic 2026');
    expect(trigger.textContent).toContain('7 noches');
    expect(fixture.nativeElement.querySelector('[data-testid="date-range-panel"]')).toBeNull();
  });

  it('selecciona inicio y regreso tocando días en el calendario y cierra automáticamente', () => {
    const fixture = createHost();
    const trigger = fixture.nativeElement.querySelector(
      '[data-testid="trip-date-range-trigger"]',
    ) as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    const day10 = fixture.nativeElement.querySelector(
      'button[data-iso="2026-12-10"]',
    ) as HTMLButtonElement;
    const day14 = fixture.nativeElement.querySelector(
      'button[data-iso="2026-12-14"]',
    ) as HTMLButtonElement;

    day10.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.start()).toBe('2026-12-10');
    expect(fixture.componentInstance.end()).toBe('');

    day14.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.start()).toBe('2026-12-10');
    expect(fixture.componentInstance.end()).toBe('2026-12-14');
    expect(fixture.nativeElement.querySelector('[data-testid="date-range-panel"]')).toBeNull();
    expect(trigger.textContent).toContain('4 noches');
  });

  it('si el segundo toque es anterior al inicio lo toma como nuevo inicio sin invertir fechas', () => {
    const fixture = createHost();
    (
      fixture.nativeElement.querySelector('[data-testid="trip-date-range-trigger"]') as HTMLElement
    ).click();
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('button[data-iso="2026-12-18"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector('button[data-iso="2026-12-12"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(fixture.componentInstance.start()).toBe('2026-12-12');
    expect(fixture.componentInstance.end()).toBe('');
    expect(fixture.nativeElement.querySelector('[data-testid="date-range-panel"]')).not.toBeNull();
  });

  it('navega de mes y de año y permite edición directa en los inputs apilados', () => {
    const fixture = createHost();
    (
      fixture.nativeElement.querySelector('[data-testid="trip-date-range-trigger"]') as HTMLElement
    ).click();
    fixture.detectChanges();

    const nextBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Mes siguiente"]',
    ) as HTMLButtonElement;
    nextBtn.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button[data-iso="2027-01-05"]')).not.toBeNull();

    const yearSelect = fixture.nativeElement.querySelector(
      'select[aria-label="Año"]',
    ) as HTMLSelectElement;
    yearSelect.value = '2028';
    yearSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button[data-iso="2028-01-10"]')).not.toBeNull();

    const startInput = fixture.nativeElement.querySelector('#trip-start-date') as HTMLInputElement;
    const endInput = fixture.nativeElement.querySelector('#trip-end-date') as HTMLInputElement;
    startInput.value = '2027-05-10';
    startInput.dispatchEvent(new Event('input'));
    endInput.value = '2027-05-14';
    endInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.componentInstance.start()).toBe('2027-05-10');
    expect(fixture.componentInstance.end()).toBe('2027-05-14');
  });
});
