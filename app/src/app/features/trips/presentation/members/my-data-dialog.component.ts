import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import {
  PERSONAL_FIELDS,
  type Member,
  type PersonalData,
  type PersonalField,
} from '../../domain/member';
import { FIELD_INPUTS, FIELD_LABELS } from './member-labels';
import { MembersStore } from './members.store';

/**
 * «Mis datos» (TV2-021, `personal-data.own`): quien no administra el viaje ve y cambia los datos
 * personales de la ficha vinculada a su cuenta, y nada más de ella.
 */
@Component({
  selector: 'tr-my-data-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent, ZardInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './my-data-dialog.component.html',
})
export class MyDataDialogComponent {
  private readonly store = inject(MembersStore);
  readonly visible = model(false);
  readonly member = input.required<Member>();
  protected readonly fields = PERSONAL_FIELDS;
  protected readonly labels = FIELD_LABELS;
  protected readonly inputs = FIELD_INPUTS;
  protected readonly notice =
    'Se guardan en la cuenta del viaje. Solo los ves tú y quien lo administra.';
  protected readonly data = signal<PersonalData>({});
  protected readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.visible()) untracked(() => void this.load());
    });
  }

  protected async load(): Promise<void> {
    this.state.set('loading');
    this.error.set(null);
    const read = await this.store
      .readPersonalData(this.member().id)
      .catch(() => ({ kind: 'failed' as const }));
    if (read.kind === 'read') this.data.set(read.data);
    this.state.set(read.kind === 'read' ? 'ready' : 'failed');
  }

  protected set(field: PersonalField, value: string): void {
    this.data.update((data) => ({ ...data, [field]: value }));
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy() || this.state() !== 'ready') return;
    this.busy.set(true);
    const error = await this.store.savePersonalData(this.member(), this.data());
    this.busy.set(false);
    this.error.set(error);
    if (!error) this.visible.set(false);
  }
}
