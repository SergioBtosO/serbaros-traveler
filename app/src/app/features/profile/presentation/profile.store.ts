import { computed, inject, Injectable, signal } from '@angular/core';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { Result } from '@/shared/kernel/domain/result';
import { GetProfileQuery } from '../application/get-profile.query';
import type { RenameTraveler } from '../application/rename-traveler.use-case';
import { SignOut } from '../application/sign-out.use-case';
import { StartAsTraveler } from '../application/start-as-traveler.use-case';
import { getInitials, type TravelerProfile } from '../domain/traveler-profile';

/**
 * Estado de UI del Viajero con Signals. Solo invoca casos de uso: no conoce Dexie ni el almacenamiento.
 * `load()` se llama una vez (lo hacen los guards) y el resto de operaciones mantiene la señal al día.
 */
@Injectable()
export class ProfileStore {
  private readonly getProfile = inject(GetProfileQuery);
  private readonly startAsTraveler = inject(StartAsTraveler);
  private readonly signOutUseCase = inject(SignOut);

  private readonly _profile = signal<TravelerProfile | null>(null);
  private loading: Promise<TravelerProfile | null> | null = null;

  readonly profile = this._profile.asReadonly();
  readonly hasProfile = computed(() => this._profile() !== null);
  /** Iniciales para el avatar (dos letras como el legacy `getInitials`, m4). */
  readonly initial = computed(() => getInitials(this._profile()?.name));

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

  /**
   * Renombra con el `RenameTraveler` del shell, que propaga el nombre a los viajes (RN-65). Es
   * obligatorio a propósito: la raíz no provee uno, para que no exista un renombrado sin propagar.
   */
  async rename(
    name: string,
    useCase: RenameTraveler,
  ): Promise<Result<TravelerProfile, DomainError>> {
    return this.track(await useCase.execute(name));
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
