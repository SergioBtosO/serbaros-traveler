import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, InjectionToken, signal } from '@angular/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { AppUpdatePort } from './app-update.port';
import { COMMON_TEXTS } from '@/shared/i18n/common.texts';
import { APP_NOTICE_TEXTS } from '../app-notices.texts';

export const APP_RELOAD = new InjectionToken<() => void>('APP_RELOAD');

/**
 * Aviso no intrusivo cuando hay una nueva versión lista de la PWA o un estado irrecuperable (D-57).
 * Solo recarga cuando el Viajero pulsa «Recargar», evitando interrumpir formularios en curso.
 */
@Component({
  selector: 'tr-app-update-banner',
  imports: [ZardButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app-update-banner.component.html',
})
export class AppUpdateBannerComponent {
  protected readonly t = APP_NOTICE_TEXTS();
  protected readonly common = COMMON_TEXTS();
  protected readonly update = inject(AppUpdatePort, { optional: true });
  private readonly document = inject(DOCUMENT);
  private readonly reloadFn = inject(APP_RELOAD, { optional: true });
  protected readonly dismissed = signal(false);
  protected readonly reloading = signal(false);

  protected async applyAndReload(): Promise<void> {
    if (this.reloading()) return;
    this.reloading.set(true);
    try {
      await this.update?.activateUpdate();
    } finally {
      this.reloadOnly();
    }
  }

  protected async recoverAndReload(): Promise<void> {
    if (this.reloading()) return;
    this.reloading.set(true);
    try {
      await this.update?.recover?.();
    } finally {
      this.reloadOnly();
    }
  }

  protected reloadOnly(): void {
    if (this.reloadFn) {
      this.reloadFn();
    } else {
      this.document.location.reload();
    }
  }

  protected dismiss(): void {
    this.dismissed.set(true);
  }
}
