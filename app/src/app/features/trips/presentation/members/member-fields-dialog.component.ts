import {
  ChangeDetectionStrategy,
  Component,
  effect,
  computed,
  inject,
  model,
  signal,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import {
  DEFAULT_MEMBER_FIELDS_CONFIG,
  PERSONAL_FIELDS,
  type FieldRequirement,
  type MemberFieldsConfig,
  type PersonalField,
} from '../../domain/member';
import { FIELD_LABELS, ACCOUNT_PERSONAL_DATA_NOTICE, PERSONAL_DATA_NOTICE } from './member-labels';
import { MembersStore } from './members.store';

/**
 * «Datos solicitados a los integrantes» (RN-11, legacy «Configuración del viaje», l. 2500): obligatorio
 * u opcional por campo; el nombre siempre es obligatorio. Con el texto honesto de D-23 en lugar de
 * «Solo el Líder ve estos datos» (RN-12).
 */
@Component({
  selector: 'tr-member-fields-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './member-fields-dialog.component.html',
})
export class MemberFieldsDialogComponent {
  private readonly store = inject(MembersStore);
  readonly visible = model(false);
  protected readonly fields = PERSONAL_FIELDS;
  protected readonly labels = FIELD_LABELS;
  protected readonly notice = computed(() =>
    this.store.inAccount() ? ACCOUNT_PERSONAL_DATA_NOTICE : PERSONAL_DATA_NOTICE,
  );
  protected readonly config = signal<MemberFieldsConfig>(DEFAULT_MEMBER_FIELDS_CONFIG);

  constructor() {
    effect(() => {
      if (this.visible())
        this.config.set(this.store.fieldsConfig() ?? DEFAULT_MEMBER_FIELDS_CONFIG);
    });
  }

  protected set(field: PersonalField, value: FieldRequirement): void {
    this.config.update((config) => ({ ...config, [field]: value }));
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (!(await this.store.configure(this.config()))) this.visible.set(false);
  }
}
