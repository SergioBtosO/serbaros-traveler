import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBell } from '@ng-icons/lucide';
import { NotificationsStore } from './notifications.store';

/** Campana de la cabecera con el número de notificaciones sin ver (J24). El shell la refresca al navegar. */
@Component({
  selector: 'tr-notification-bell',
  imports: [RouterLink, NgIcon],
  viewProviders: [provideIcons({ lucideBell })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      routerLink="/notificaciones"
      class="border-border/80 bg-card/70 hover:bg-muted relative inline-flex size-11 items-center justify-center rounded-xl border transition-colors lg:size-10"
      [attr.aria-label]="label()"
      data-testid="notification-bell"
    >
      <ng-icon name="lucideBell" aria-hidden="true" />
      @if (store.unseen() > 0) {
        <span
          class="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E11D48] px-1 text-[10px] font-bold text-white"
          aria-hidden="true"
          data-testid="notification-badge"
          >{{ store.badge() }}</span
        >
      }
    </a>
  `,
})
export class NotificationBellComponent {
  protected readonly store = inject(NotificationsStore);
  protected readonly label = computed(() =>
    this.store.unseen() ? `Notificaciones, ${this.store.unseen()} sin ver` : 'Notificaciones',
  );
}
