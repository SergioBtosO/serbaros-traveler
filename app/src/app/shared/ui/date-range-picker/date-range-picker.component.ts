import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  type OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertCircle,
  lucideCalendarRange,
  lucideChevronDown,
  lucideChevronLeft,
  lucideChevronRight,
} from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardInputComponent } from '@/shared/components/input';
import { Clock } from '@/shared/kernel/application/clock';

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;
const MS_PER_DAY = 86_400_000;

interface ParsedIso {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export interface CalendarDayCell {
  readonly iso: string;
  readonly day: number;
  readonly inMonth: boolean;
  readonly isStart: boolean;
  readonly isEnd: boolean;
  readonly inRange: boolean;
  readonly isPreview: boolean;
  readonly isToday: boolean;
  readonly ariaLabel: string;
}

const fmtShortNoYear = new Intl.DateTimeFormat('es', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const fmtShortWithYear = new Intl.DateTimeFormat('es', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const fmtMonthName = new Intl.DateTimeFormat('es', {
  month: 'long',
  timeZone: 'UTC',
});
const fmtLongDay = new Intl.DateTimeFormat('es', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function parseIso(iso: string): ParsedIso | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function toUtcMs(p: ParsedIso): number {
  return Date.UTC(p.year, p.month - 1, p.day);
}

function toIsoFromUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildYearMonth(year: number, month: number): { year: number; month: number } {
  const d = new Date(Date.UTC(year, month - 1, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

/**
 * Selector unificado de rango de fechas (inicio + regreso) con calendario único en flujo
 * y entradas de fecha apiladas para teclado/edición directa sin solapamientos en Safari/iPad.
 */
@Component({
  selector: 'tr-date-range-picker',
  imports: [ZardButtonComponent, ZardInputComponent, NgIcon],
  viewProviders: [
    provideIcons({
      lucideAlertCircle,
      lucideCalendarRange,
      lucideChevronDown,
      lucideChevronLeft,
      lucideChevronRight,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './date-range-picker.component.html',
})
export class DateRangePickerComponent implements OnInit {
  private readonly clock = inject(Clock);

  readonly startDate = input('');
  readonly endDate = input('');
  readonly startInputId = input('trip-start-date');
  readonly endInputId = input('trip-end-date');
  readonly startLabel = input('Fecha de inicio');
  readonly endLabel = input('Fecha de regreso');
  readonly borderClass = input('border-border');
  readonly startError = input<string | null>(null);
  readonly endError = input<string | null>(null);
  readonly defaultOpen = input(false);

  readonly startDateChange = output<string>();
  readonly endDateChange = output<string>();
  readonly blurred = output<'start' | 'end'>();

  protected readonly weekdays = WEEKDAYS;
  protected readonly open = signal(false);
  protected readonly picking = signal<'start' | 'end'>('start');
  protected readonly hoverIso = signal<string | null>(null);
  protected readonly viewYear = signal(2026);
  protected readonly viewMonth = signal(1);

  private readonly triggerBtn = viewChild<ElementRef<HTMLButtonElement>>('triggerBtn');
  private readonly startInput = viewChild<ElementRef<HTMLInputElement>>('startInput');
  private readonly endInput = viewChild<ElementRef<HTMLInputElement>>('endInput');

  protected readonly panelId = computed(() => `${this.startInputId()}-range-panel`);
  protected readonly todayIso = computed(() => this.clock.today());

  protected readonly viewMonthLabel = computed(() => {
    const d = new Date(Date.UTC(this.viewYear(), this.viewMonth() - 1, 1));
    return fmtMonthName.format(d);
  });

  protected readonly yearOptions = computed(() => {
    const todayParsed = parseIso(this.todayIso());
    const startParsed = parseIso(this.startDate());
    const endParsed = parseIso(this.endDate());
    const currentYear = todayParsed?.year ?? 2026;
    const minYear = Math.min(
      currentYear - 2,
      startParsed?.year ?? currentYear,
      endParsed?.year ?? currentYear,
      this.viewYear(),
    );
    const maxYear = Math.max(
      currentYear + 6,
      startParsed?.year ?? currentYear,
      endParsed?.year ?? currentYear,
      this.viewYear(),
    );
    const years: number[] = [];
    for (let y = minYear; y <= maxYear; y++) years.push(y);
    return years;
  });

  protected readonly summaryText = computed(() => {
    const s = parseIso(this.startDate());
    const e = parseIso(this.endDate());
    if (s && e) {
      const startText =
        s.year === e.year
          ? fmtShortNoYear.format(new Date(toUtcMs(s)))
          : fmtShortWithYear.format(new Date(toUtcMs(s)));
      const endText = fmtShortWithYear.format(new Date(toUtcMs(e)));
      return `${startText} → ${endText}`;
    }
    if (s) {
      return `${fmtShortWithYear.format(new Date(toUtcMs(s)))} → Elige regreso`;
    }
    return 'Elegir inicio y regreso';
  });

  protected readonly startPillText = computed(() => {
    const s = parseIso(this.startDate());
    return s ? fmtShortWithYear.format(new Date(toUtcMs(s))) : 'Sin elegir';
  });

  protected readonly endPillText = computed(() => {
    const e = parseIso(this.endDate());
    return e ? fmtShortWithYear.format(new Date(toUtcMs(e))) : 'Sin elegir';
  });

  protected readonly nightsLabel = computed(() => {
    const s = parseIso(this.startDate());
    const e = parseIso(this.endDate());
    if (!s || !e) return null;
    const diff = Math.round((toUtcMs(e) - toUtcMs(s)) / MS_PER_DAY);
    if (diff < 0) return null;
    if (diff === 0) return 'Mismo día';
    return diff === 1 ? '1 noche' : `${diff} noches`;
  });

  protected readonly days = computed<readonly CalendarDayCell[]>(() => {
    const year = this.viewYear();
    const month = this.viewMonth();
    const first = new Date(Date.UTC(year, month - 1, 1));
    const offsetMon = (first.getUTCDay() + 6) % 7;
    const gridStartMs = Date.UTC(year, month - 1, 1 - offsetMon);

    const sIso = parseIso(this.startDate()) ? this.startDate() : '';
    const eIso = parseIso(this.endDate()) ? this.endDate() : '';
    const hover = this.picking() === 'end' ? this.hoverIso() : null;
    const today = this.todayIso();

    const previewEnd = sIso && !eIso && hover && hover >= sIso ? hover : '';
    const effectiveEnd = eIso && (!sIso || eIso >= sIso) ? eIso : previewEnd;

    const cells: CalendarDayCell[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStartMs + i * MS_PER_DAY);
      const iso = toIsoFromUtc(d);
      const inMonth = d.getUTCFullYear() === year && d.getUTCMonth() + 1 === month;
      const isStart = Boolean(sIso && iso === sIso);
      const isEnd = Boolean(eIso && iso === eIso);
      const inRange = Boolean(sIso && effectiveEnd && iso > sIso && iso < effectiveEnd);
      const isPreview = Boolean(previewEnd && iso > sIso && iso <= previewEnd && !eIso);

      cells.push({
        iso,
        day: d.getUTCDate(),
        inMonth,
        isStart,
        isEnd,
        inRange,
        isPreview,
        isToday: iso === today,
        ariaLabel: fmtLongDay.format(d),
      });
    }
    return cells;
  });

  ngOnInit(): void {
    this.syncViewToDates();
    if (this.defaultOpen()) {
      this.open.set(true);
    }
  }

  /** Enfoca el campo de fecha indicado abriendo el panel inline si está cerrado. */
  focus(part: 'start' | 'end' = 'start'): void {
    this.picking.set(part);
    if (!this.open()) {
      this.syncViewToDates();
      this.open.set(true);
    }
    setTimeout(() => {
      const target =
        part === 'start'
          ? this.startInput()?.nativeElement
          : (this.endInput()?.nativeElement ?? this.triggerBtn()?.nativeElement);
      target?.focus();
    });
  }

  protected toggle(): void {
    const next = !this.open();
    if (next) {
      this.syncViewToDates();
      this.picking.set('start');
    } else {
      this.hoverIso.set(null);
    }
    this.open.set(next);
  }

  protected closePanel(): void {
    this.open.set(false);
    this.hoverIso.set(null);
    this.blurred.emit('start');
    this.blurred.emit('end');
  }

  protected shiftMonth(delta: number): void {
    const shifted = buildYearMonth(this.viewYear(), this.viewMonth() + delta);
    this.viewYear.set(shifted.year);
    this.viewMonth.set(shifted.month);
  }

  protected onYearSelect(event: Event): void {
    const select = event.target instanceof HTMLSelectElement ? event.target : null;
    const year = select ? Number(select.value) : NaN;
    if (Number.isInteger(year)) {
      this.viewYear.set(year);
    }
  }

  protected pickDay(iso: string): void {
    const start = parseIso(this.startDate()) ? this.startDate() : '';
    const end = parseIso(this.endDate()) ? this.endDate() : '';

    if (this.picking() === 'start' || !start) {
      this.startDateChange.emit(iso);
      this.blurred.emit('start');
      if (end) {
        this.endDateChange.emit('');
      }
      this.picking.set('end');
      return;
    }

    if (iso < start) {
      this.startDateChange.emit(iso);
      this.blurred.emit('start');
      if (end) {
        this.endDateChange.emit('');
      }
      this.picking.set('end');
      return;
    }

    this.endDateChange.emit(iso);
    this.blurred.emit('start');
    this.blurred.emit('end');
    this.picking.set('start');
    this.hoverIso.set(null);
    this.open.set(false);
  }

  protected onNativeInput(part: 'start' | 'end', event: Event): void {
    const inputEl = event.target instanceof HTMLInputElement ? event.target : null;
    if (!inputEl) return;
    if (part === 'start') {
      this.startDateChange.emit(inputEl.value);
    } else {
      this.endDateChange.emit(inputEl.value);
    }
    const parsed = parseIso(inputEl.value);
    if (parsed) {
      this.viewYear.set(parsed.year);
      this.viewMonth.set(parsed.month);
    }
  }

  protected onNativeBlur(part: 'start' | 'end'): void {
    this.blurred.emit(part);
  }

  protected dayButtonClass(cell: CalendarDayCell): string {
    const selected = cell.isStart || cell.isEnd;
    if (selected) {
      const radius =
        cell.isStart && cell.isEnd ? 'rounded-lg' : cell.isStart ? 'rounded-s-lg' : 'rounded-e-lg';
      return `bg-[#10D9B5] text-[#080D1A] font-bold ${radius}`;
    }
    if (cell.inRange) {
      return 'bg-[#10D9B5]/20 text-foreground rounded-none hover:bg-[#10D9B5]/30';
    }
    if (cell.isPreview) {
      return 'bg-[#10D9B5]/12 text-foreground rounded-none';
    }
    if (!cell.inMonth) {
      return 'text-muted-foreground/55 hover:bg-muted/60 rounded-lg';
    }
    if (cell.isToday) {
      return 'text-teal-800 dark:text-[#10D9B5] font-semibold ring-1 ring-[#10D9B5]/50 hover:bg-muted rounded-lg';
    }
    return 'text-foreground hover:bg-muted rounded-lg';
  }

  private syncViewToDates(): void {
    const target =
      parseIso(this.startDate()) ?? parseIso(this.endDate()) ?? parseIso(this.todayIso());
    if (target) {
      this.viewYear.set(target.year);
      this.viewMonth.set(target.month);
    }
  }
}
