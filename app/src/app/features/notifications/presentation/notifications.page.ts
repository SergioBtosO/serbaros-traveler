import { ChangeDetectionStrategy, Component, inject, type OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight } from '@ng-icons/lucide';
import { Clock } from '@/shared/kernel/application/clock';
import { notificationLink } from './notification-target';
import { NotificationsStore } from './notifications.store';
import { formatRelativeWhen } from './relative-time';

/** Notificaciones (P06, TV1-019): pendientes con enlace a su destino y actividad reciente. */
@Component({
  selector: 'tr-notifications-page',
  imports: [RouterLink, NgIcon],
  viewProviders: [provideIcons({ lucideChevronRight })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notifications.page.html',
})
export class NotificationsPage implements OnInit {
  protected readonly store = inject(NotificationsStore);
  protected readonly linkFor = notificationLink;
  private readonly clock = inject(Clock);

  ngOnInit(): void {
    void this.store.open();
  }

  protected formatWhen(iso: string): string {
    return formatRelativeWhen(iso, this.clock.now());
  }
}
