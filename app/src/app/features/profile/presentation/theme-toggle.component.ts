import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMoon, lucideSun } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ThemeStore } from './theme.store';

@Component({
  selector: 'tr-theme-toggle',
  imports: [ZardButtonComponent, NgIcon],
  viewProviders: [provideIcons({ lucideMoon, lucideSun })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      z-button
      zType="ghost"
      zSize="sm"
      type="button"
      (click)="store.toggle()"
      [attr.aria-label]="label()"
    >
      <ng-icon [name]="icon()" aria-hidden="true" />
      <span class="hidden sm:inline">{{ short() }}</span>
    </button>
  `,
})
export class ThemeToggleComponent {
  protected readonly store = inject(ThemeStore);
  protected readonly isDaylight = computed(() => this.store.theme() === 'daylight');
  protected readonly icon = computed(() => (this.isDaylight() ? 'lucideMoon' : 'lucideSun'));
  protected readonly short = computed(() => (this.isDaylight() ? 'Oscuro' : 'Claro'));
  protected readonly label = computed(() =>
    this.isDaylight() ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro',
  );
}
