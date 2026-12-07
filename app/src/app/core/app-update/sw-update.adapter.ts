import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';
import type { AppVersionSnapshot } from '@/shared/kernel/application/app-version';
import { AppUpdatePort } from './app-update.port';

const RELOADED_HASH_KEY = 'tr_sw_reloaded_hash';
const CONTROLLER_CHANGE_TIMEOUT_MS = 1500;

/**
 * Adaptador Angular Service Worker para `AppUpdatePort` (D-57).
 * En entornos sin SW habilitado (desarrollo o navegadores sin soporte) degrada en neutro.
 */
@Injectable()
export class SwUpdateAdapter extends AppUpdatePort {
  private readonly swUpdate = inject(SwUpdate);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  private readonly _updateAvailable = signal(false);
  private readonly _unrecoverable = signal(false);
  private readonly _currentHash = signal<string | null>(null);
  private latestVersionHash: string | null = null;

  override readonly updateAvailable = this._updateAvailable.asReadonly();
  override readonly unrecoverable = this._unrecoverable.asReadonly();
  override readonly currentHash = this._currentHash.asReadonly();

  constructor() {
    super();
    if (!this.swUpdate.isEnabled) return;

    this.swUpdate.versionUpdates.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this._currentHash.set(event.currentVersion.hash);
        const storedHash = this.readReloadedHash();
        if (storedHash && storedHash === event.currentVersion.hash) {
          this.clearReloadedHash();
        }
        if (storedHash && storedHash === event.latestVersion.hash) {
          return;
        }
        this.latestVersionHash = event.latestVersion.hash;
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
    if (this.latestVersionHash) {
      this.writeReloadedHash(this.latestVersionHash);
    }
    try {
      const controllerWait = this.waitForControllerChange();
      const activated = await this.swUpdate.activateUpdate();
      if (activated) {
        await controllerWait;
      }
      return activated;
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

  /**
   * Recuperación ante estado irrecuperable: desregistra los Service Workers y limpia las cachés
   * `ngsw:*` para que la recarga no vuelva a servir el SW corrupto o desfasado.
   */
  override async recover(): Promise<void> {
    this.clearReloadedHash();
    try {
      const win = this.document.defaultView;
      const sw = win?.navigator?.serviceWorker;
      if (sw && typeof sw.getRegistrations === 'function') {
        const regs = await sw.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if (win?.caches && typeof win.caches.keys === 'function') {
        const keys = await win.caches.keys();
        await Promise.all(
          keys.filter((k) => k.startsWith('ngsw:')).map((k) => win.caches.delete(k)),
        );
      }
    } catch {
      // Si la API de caches/SW falla, igualmente continuamos con la recarga.
    }
  }

  async readVersion(): Promise<AppVersionSnapshot> {
    const swEnabled = this.swUpdate.isEnabled;
    let hash = this._currentHash();
    let timestamp: number | null = null;
    try {
      const res = await fetch('/ngsw.json', { cache: 'no-store' });
      if (res.ok) {
        const manifest = (await res.json()) as {
          timestamp?: number;
          hashTable?: Record<string, string>;
        };
        if (typeof manifest.timestamp === 'number') timestamp = manifest.timestamp;
        if (!hash && manifest.hashTable) {
          const indexHash = manifest.hashTable['/index.html'];
          if (indexHash) hash = indexHash;
        }
      }
    } catch {
      // Sin red o sin ngsw.json (entorno dev)
    }
    return { swEnabled, hash, timestamp };
  }

  private waitForControllerChange(): Promise<void> {
    const sw = this.document.defaultView?.navigator?.serviceWorker;
    if (!sw || typeof sw.addEventListener !== 'function' || !sw.controller) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        sw.removeEventListener('controllerchange', done);
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, CONTROLLER_CHANGE_TIMEOUT_MS);
      sw.addEventListener('controllerchange', done, { once: true });
    });
  }

  private readReloadedHash(): string | null {
    try {
      return this.document.defaultView?.sessionStorage?.getItem(RELOADED_HASH_KEY) ?? null;
    } catch {
      return null;
    }
  }

  private writeReloadedHash(hash: string): void {
    try {
      this.document.defaultView?.sessionStorage?.setItem(RELOADED_HASH_KEY, hash);
    } catch {
      // sessionStorage no disponible (modo privado restrictivo)
    }
  }

  private clearReloadedHash(): void {
    try {
      this.document.defaultView?.sessionStorage?.removeItem(RELOADED_HASH_KEY);
    } catch {
      // sessionStorage no disponible
    }
  }
}
