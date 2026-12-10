import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';

/**
 * Signal reactivo de conectividad basado en `navigator.onLine` y los eventos `online` / `offline`.
 */
@Injectable({ providedIn: 'root' })
export class ConnectivityService {
  private readonly document = inject(DOCUMENT);

  readonly isOnline = signal<boolean>(this.readOnline());

  constructor() {
    const win = this.document.defaultView;
    if (!win) return;
    const onOnline = () => this.isOnline.set(true);
    const onOffline = () => this.isOnline.set(false);
    win.addEventListener('online', onOnline);
    win.addEventListener('offline', onOffline);
    inject(DestroyRef).onDestroy(() => {
      win.removeEventListener('online', onOnline);
      win.removeEventListener('offline', onOffline);
    });
  }

  private readOnline(): boolean {
    const nav = this.document.defaultView?.navigator;
    return nav ? nav.onLine : true;
  }
}
