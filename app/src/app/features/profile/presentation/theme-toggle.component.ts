import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMoon, lucideSun } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ThemeStore } from './theme.store';
import { THEME_TEXTS } from './theme.texts';

@Component({
  selector: 'tr-theme-toggle',
  imports: [ZardButtonComponent, NgIcon],
  viewProviders: [provideIcons({ lucideMoon, lucideSun })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      z-button
      zType="outline"
      type="button"
      class="bg-card/70 h-11 min-w-11 rounded-xl px-3 text-xs font-semibold md:h-10 md:min-w-0"
      (click)="store.toggle()"
      [attr.aria-label]="label()"
    >
      <ng-icon [name]="icon()" aria-hidden="true" />
      <span class="hidden sm:inline">{{ short() }}</span>
    </button>
  `,
})
export class ThemeToggleComponent {
  private readonly t = THEME_TEXTS();
  protected readonly store = inject(ThemeStore);
  protected readonly isDaylight = computed(() => this.store.theme() === 'daylight');
  protected readonly icon = computed(() => (this.isDaylight() ? 'lucideMoon' : 'lucideSun'));
  protected readonly short = computed(() => (this.isDaylight() ? this.t.dark : this.t.light));
  protected readonly label = computed(() => (this.isDaylight() ? this.t.toDark : this.t.toLight));
}
