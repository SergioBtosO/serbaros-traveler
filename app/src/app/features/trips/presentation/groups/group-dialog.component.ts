import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  model,
  signal,
} from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDialogImports } from '@/shared/components/dialog/dialog.imports';
import { ZardInputComponent } from '@/shared/components/input';
import type { MemberId } from '@/shared/kernel/domain/ids';
import { GROUP_TYPES, type Group, type GroupType } from '../../domain/group';
import { GROUP_TYPE_LABELS } from './group-labels';
import { GroupsStore } from './groups.store';

/**
 * Nuevo grupo o editar grupo personalizado (legacy `openSubgroupModal`): nombre, uno o varios tipos y
 * las personas. Si coincide con otro grupo en las personas, el dominio les suma los tipos (RN-19).
 */
@Component({
  selector: 'tr-group-dialog',
  imports: [...ZardDialogImports, ZardButtonComponent, ZardInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './group-dialog.component.html',
})
export class GroupDialogComponent {
  protected readonly store = inject(GroupsStore);
  readonly visible = model(false);
  readonly group = model<Group | null>(null);

  protected readonly types = GROUP_TYPES.map((value) => ({
    value,
    label: GROUP_TYPE_LABELS[value],
  }));
  protected readonly heading = computed(() =>
    this.group() ? `Editar grupo ${this.group()!.name}` : 'Nuevo grupo',
  );
  protected readonly name = signal('');
  protected readonly selectedTypes = signal<ReadonlySet<GroupType>>(new Set());
  protected readonly selectedMembers = signal<ReadonlySet<MemberId>>(new Set());
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      const group = this.group();
      this.error.set(null);
      this.name.set(group?.name ?? '');
      this.selectedTypes.set(new Set(group?.types ?? []));
      this.selectedMembers.set(new Set(group?.memberIds ?? []));
    });
  }

  protected toggleType(type: GroupType, checked: boolean): void {
    this.selectedTypes.update((set) => toggled(set, type, checked));
  }

  protected toggleMember(id: MemberId, checked: boolean): void {
    this.selectedMembers.update((set) => toggled(set, id, checked));
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    this.busy.set(true);
    const error = await this.store.save(
      this.group()?.id ?? null,
      this.name(),
      [...this.selectedTypes()],
      [...this.selectedMembers()],
    );
    this.busy.set(false);
    this.error.set(error);
    if (!error) this.visible.set(false);
  }
}

function toggled<T>(set: ReadonlySet<T>, value: T, checked: boolean): ReadonlySet<T> {
  const next = new Set(set);
  if (checked) next.add(value);
  else next.delete(value);
  return next;
}
