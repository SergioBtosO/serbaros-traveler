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
  template: `
    @let view = store.view();
    <div class="mx-auto flex max-w-3xl flex-col gap-6 p-4 md:p-6">
      <p class="text-muted-foreground">
        Lo que tienes pendiente y lo último que cambió en tus viajes.
      </p>

      <section aria-labelledby="notif-pending">
        <h2 id="notif-pending" class="font-display text-lg font-bold">Pendientes</h2>
        @if (view.pending.length) {
          <ul class="mt-3 flex flex-col gap-2">
            @for (n of view.pending; track n.key) {
              @let link = linkFor(n.tripId, n.target);
              <li>
                <a
                  class="bg-card hover:border-primary flex items-center gap-3 rounded-xl border px-3.5 py-3 text-sm transition-colors"
                  [routerLink]="link.commands"
                  [queryParams]="link.queryParams"
                >
                  <span class="flex-1 font-semibold">{{ n.text }}</span>
                  @if (!n.seen) {
                    <span class="bg-destructive size-2 rounded-full" aria-hidden="true"></span>
                    <span class="sr-only">Nueva</span>
                  }
                  <ng-icon name="lucideChevronRight" aria-hidden="true" />
                </a>
              </li>
            }
          </ul>
        } @else {
          <p class="text-muted-foreground mt-3 rounded-xl border border-dashed px-3.5 py-4 text-sm">
            {{
              view.hasTrips
                ? 'Todo al día. No tienes nada pendiente.'
                : 'Cuando crees un viaje, aquí verás reservas pendientes, fechas cercanas y personas por confirmar.'
            }}
          </p>
        }
      </section>

      <section aria-labelledby="notif-activity">
        <h2 id="notif-activity" class="font-display text-lg font-bold">Actividad reciente</h2>
        @if (view.activity.length) {
          <ul class="mt-3 flex flex-col gap-2">
            @for (a of view.activity; track $index) {
              <li class="bg-card rounded-xl border px-3.5 py-3 text-sm">
                <p>{{ a.message }}</p>
                <p class="text-muted-foreground text-xs">
                  {{ a.tripTitle }} · {{ formatWhen(a.at) }}
                </p>
              </li>
            }
          </ul>
        } @else {
          <p class="text-muted-foreground mt-3 rounded-xl border border-dashed px-3.5 py-4 text-sm">
            Aún no hay actividad.
          </p>
        }
      </section>
    </div>
  `,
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
