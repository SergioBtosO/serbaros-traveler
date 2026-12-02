import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';
import { AppUpdatePort } from './app-update.port';

/**
 * Adaptador Angular Service Worker para `AppUpdatePort` (D-57).
 * En entornos sin SW habilitado (desarrollo o navegadores sin soporte) degrada en neutro.
 */
@Injectable()
export class SwUpdateAdapter extends AppUpdatePort {
  private readonly swUpdate = inject(SwUpdate);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _updateAvailable = signal(false);
  private readonly _unrecoverable = signal(false);

  override readonly updateAvailable = this._updateAvailable.asReadonly();
  override readonly unrecoverable = this._unrecoverable.asReadonly();

  constructor() {
    super();
    if (!this.swUpdate.isEnabled) return;

    this.swUpdate.versionUpdates.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this._updateAvailable.set(true);
      } else if (event.type === 'VERSION_INSTALLATION_FAILED') {
        this._unrecoverable.set(true);
      }
    });

    this.swUpdate.unrecoverable.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this._unrecoverable.set(true);
    });
  }

  override async activateUpdate(): Promise<boolean> {
    if (!this.swUpdate.isEnabled) return false;
    try {
      return await this.swUpdate.activateUpdate();
    } catch {
      return false;
    }
  }

  override async checkForUpdate(): Promise<boolean> {
    if (!this.swUpdate.isEnabled) return false;
    try {
      return await this.swUpdate.checkForUpdate();
    } catch {
      return false;
    }
  }
}
