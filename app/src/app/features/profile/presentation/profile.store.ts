import { computed, inject, Injectable, signal } from '@angular/core';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { Result } from '@/shared/kernel/domain/result';
import { GetProfileQuery } from '../application/get-profile.query';
import { MarkNotificationsSeen } from '../application/mark-notifications-seen.use-case';
import { RenameTraveler } from '../application/rename-traveler.use-case';
import { SignOut } from '../application/sign-out.use-case';
import { StartAsTraveler } from '../application/start-as-traveler.use-case';
import type { TravelerProfile } from '../domain/traveler-profile';

/**
 * Estado de UI del Viajero con Signals. Solo invoca casos de uso: no conoce Dexie ni el almacenamiento.
 * `load()` se llama una vez (lo hacen los guards) y el resto de operaciones mantiene la señal al día.
 */
@Injectable()
export class ProfileStore {
  private readonly getProfile = inject(GetProfileQuery);
  private readonly startAsTraveler = inject(StartAsTraveler);
  private readonly renameTraveler = inject(RenameTraveler);
  private readonly signOutUseCase = inject(SignOut);
  private readonly markSeen = inject(MarkNotificationsSeen);

  private readonly _profile = signal<TravelerProfile | null>(null);
  private loading: Promise<TravelerProfile | null> | null = null;

  readonly profile = this._profile.asReadonly();
  readonly hasProfile = computed(() => this._profile() !== null);
  /** Inicial para el avatar (como el legacy: primera letra en mayúscula, o «V»). */
  readonly initial = computed(() => (this._profile()?.name.charAt(0) || 'V').toUpperCase());
  readonly seenNotifications = computed(() => new Set(this._profile()?.seenNotifications ?? []));

  /** Carga el perfil una sola vez por sesión. Si IndexedDB no responde, se trata como sin perfil. */
  load(): Promise<TravelerProfile | null> {
    this.loading ??= this.getProfile.execute().then(
      (profile) => {
        this._profile.set(profile);
        return profile;
      },
      () => null,
    );
    return this.loading;
  }

  async start(name: string): Promise<Result<TravelerProfile, DomainError>> {
    return this.track(await this.startAsTraveler.execute(name));
  }

  async rename(name: string): Promise<Result<TravelerProfile, DomainError>> {
    return this.track(await this.renameTraveler.execute(name));
  }

  async markNotificationsSeen(pendingKeys: readonly string[]): Promise<void> {
    this.track(await this.markSeen.execute(pendingKeys));
  }

  async signOut(): Promise<Result<void, DomainError>> {
    const result = await this.signOutUseCase.execute();
    if (result.ok) {
      this._profile.set(null);
      this.loading = Promise.resolve(null);
    }
    return result;
  }

  private track(
    result: Result<TravelerProfile, DomainError>,
  ): Result<TravelerProfile, DomainError> {
    if (result.ok) {
      this._profile.set(result.value);
      this.loading = Promise.resolve(result.value);
    }
    return result;
  }
}
