import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { PHOTO_MIME_TYPES } from '../../application/experience.use-cases';
import type { ScheduleItem } from '../../domain/schedule-builder';
import { itemTitle } from '../agenda-labels';
import { AgendaStore } from '../agenda.store';

/**
 * «Calificar y reseñar» (M10, legacy `openAgendaRatingModal`, l. 13182): hecho, nota de 1 a 5,
 * reseña y foto. La foto se comprime y se guarda en `FileStorage` en cuanto se elige (RN-50, D-27).
 */
@Component({
  selector: 'tr-experience-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './experience-dialog.component.html',
})
export class ExperienceDialogComponent {
  protected readonly store = inject(AgendaStore);
  readonly visible = model(false);
  readonly item = input<ScheduleItem | null>(null);
  readonly viewPhoto = output<ScheduleItem>();

  protected readonly accept = PHOTO_MIME_TYPES.join(',');
  protected readonly stars = [1, 2, 3, 4, 5];
  /** Etiquetas de cada nota (RN-49, legacy `STAR_LABELS`, l. 12287). */
  protected readonly ratingLabels = ['Malo', 'Regular', 'Bueno', 'Muy bueno', 'Imperdible'];
  protected readonly done = signal(false);
  protected readonly rating = signal<number | null>(null);
  protected readonly review = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly status = signal('');
  protected readonly busy = signal(false);

  protected readonly experience = computed(() => {
    const item = this.item();
    return item ? this.store.experienceOf(item) : undefined;
  });
  protected readonly heading = computed(() => {
    const item = this.item();
    if (!item) return 'Calificar';
    const stop = item.stopId ? (this.store.stopNames().get(item.stopId) ?? null) : null;
    return `Calificar: ${itemTitle(item, stop)}`;
  });

  constructor() {
    // Solo al abrir o al cambiar de elemento: subir o quitar la foto recarga la agenda y no debe
    // reponer lo que se está editando (nota, hecho, reseña).
    effect(() => {
      if (!this.visible()) return;
      this.item();
      const exp = untracked(() => this.experience());
      this.error.set(null);
      this.status.set('');
      this.done.set(exp?.done ?? false);
      this.rating.set(exp?.rating ?? null);
      this.review.set(exp?.review ?? '');
    });
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const item = this.item();
    if (!item || this.busy()) return;
    this.busy.set(true);
    const error = await this.store.saveExperience(item, {
      done: this.done(),
      rating: this.rating(),
      review: this.review(),
    });
    this.busy.set(false);
    this.error.set(error);
    if (!error) this.visible.set(false);
  }

  protected async pickPhoto(event: Event): Promise<void> {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    const item = this.item();
    target.value = '';
    if (!file || !item) return;
    this.busy.set(true);
    this.status.set('Guardando foto…');
    const error = await this.store.setPhoto(item, file);
    this.busy.set(false);
    this.error.set(error);
    this.status.set(error ? '' : 'Foto guardada.');
  }

  protected async removePhoto(): Promise<void> {
    const item = this.item();
    if (!item) return;
    const error = await this.store.removePhoto(item);
    this.error.set(error);
    this.status.set(error ? '' : 'Foto quitada.');
  }
}
