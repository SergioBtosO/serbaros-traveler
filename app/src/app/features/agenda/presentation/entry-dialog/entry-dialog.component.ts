import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import { ZardSelectImports } from '@/shared/components/select/select.imports';
import type { LocalDate } from '@/shared/kernel/domain/time';
import {
  AGENDA_ENTRY_TYPES,
  DEFAULT_ENTRY_TIME,
  type AgendaEntry,
  type AgendaEntryDraft,
} from '../../domain/agenda-entry';
import { ENTRY_TYPE_LABELS } from '../agenda-labels';
import { AgendaStore } from '../agenda.store';

/**
 * «Nueva actividad del día» y editar entrada (M09, legacy `openAgendaEntryModal`, l. 13127): fecha y
 * título obligatorios, hora (10:00 por defecto, RN-48), tipo, lugar y notas.
 */
@Component({
  selector: 'tr-entry-dialog',
  imports: [...ZardDialogImports, ...ZardSelectImports, ZardButtonComponent, ZardInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './entry-dialog.component.html',
})
export class EntryDialogComponent {
  protected readonly store = inject(AgendaStore);
  readonly visible = model(false);
  readonly entry = input<AgendaEntry | null>(null);
  readonly date = input<LocalDate | null>(null);

  protected readonly types = AGENDA_ENTRY_TYPES.map((value) => ({
    value,
    label: ENTRY_TYPE_LABELS[value],
  }));
  protected readonly form = signal<AgendaEntryDraft>(blank(''));
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const entry = this.entry();
      this.error.set(null);
      this.form.set(
        entry
          ? {
              date: entry.date,
              time: entry.time ?? '',
              type: entry.type,
              title: entry.title,
              location: entry.location,
              notes: entry.notes,
            }
          : blank(this.date() ?? this.store.selectedDate()),
      );
    });
  }

  protected set(field: keyof AgendaEntryDraft, value: string): void {
    this.form.update((form) => ({ ...form, [field]: value }));
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    this.busy.set(true);
    const error = await this.store.saveEntry(this.entry()?.id ?? null, this.form());
    this.busy.set(false);
    this.error.set(error);
    if (!error) this.visible.set(false);
  }
}

function blank(date: string): AgendaEntryDraft {
  return { date, time: DEFAULT_ENTRY_TIME, type: 'activity', title: '', location: '', notes: '' };
}
