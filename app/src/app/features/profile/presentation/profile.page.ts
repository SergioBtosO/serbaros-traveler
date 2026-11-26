import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ZardAvatarComponent } from '@/shared/components/avatar';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardImports } from '@/shared/components/card';
import { ZardInputComponent } from '@/shared/components/input';
import { TRAVELER_NAME_MAX } from '../domain/traveler-profile';
import type { ThemeName } from '../domain/theme';
import { ProfileStore } from './profile.store';
import { profileErrorMessage } from './profile-messages';
import { SignOutDialogComponent } from './sign-out-dialog.component';
import { ThemeStore } from './theme.store';

/**
 * Perfil (P07, TV1-018): nombre, apariencia, respaldo y sesión. El respaldo JSON y «Borrar todos los
 * datos» (D-26) viven en `/respaldo` (data-portability). Pendiente: los KPI del Viajero (RN-69).
 */
@Component({
  selector: 'tr-profile-page',
  imports: [
    DatePipe,
    ZardAvatarComponent,
    ZardButtonComponent,
    ZardInputComponent,
    RouterLink,
    SignOutDialogComponent,
    ...ZardCardImports,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.profile(); as profile) {
      <section
        class="mx-auto flex max-w-3xl flex-col gap-6 p-4 md:p-6"
        aria-labelledby="profile-title"
      >
        <div class="flex items-center gap-4">
          <z-avatar zSize="lg" [zFallback]="store.initial()" [zAlt]="profile.name" />
          <div>
            <h2 id="profile-title" class="font-display text-2xl font-bold">{{ profile.name }}</h2>
            <p class="text-muted-foreground text-sm">
              Viajero desde {{ profile.createdAt | date: 'longDate' }}
            </p>
          </div>
        </div>

        <z-card>
          <z-card-header>
            <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
              Tus datos
            </h3>
          </z-card-header>
          <z-card-content>
            <form
              class="flex flex-col gap-2 sm:flex-row sm:items-end"
              (submit)="rename($event)"
              novalidate
            >
              <div class="flex flex-1 flex-col gap-1">
                <label for="profile-name" class="text-sm font-medium">Nombre</label>
                <input
                  z-input
                  id="profile-name"
                  type="text"
                  autocomplete="given-name"
                  [attr.maxlength]="max"
                  [value]="profile.name"
                  [attr.aria-invalid]="nameError() ? true : null"
                  [attr.aria-describedby]="nameError() ? 'profile-name-error' : 'profile-name-hint'"
                  (input)="draft.set($any($event.target).value)"
                />
              </div>
              <button z-button type="submit">Guardar</button>
            </form>
            @if (nameError()) {
              <p id="profile-name-error" class="text-destructive mt-2 text-sm" role="alert">
                {{ nameError() }}
              </p>
            } @else if (saved()) {
              <p class="text-muted-foreground mt-2 text-sm" role="status">Nombre actualizado</p>
            }
            <p id="profile-name-hint" class="text-muted-foreground mt-2 text-sm">
              Por ahora tu perfil vive solo en este dispositivo. Más adelante podrás iniciar sesión
              y sincronizarlo.
            </p>
          </z-card-content>
        </z-card>

        <z-card>
          <z-card-header>
            <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
              Apariencia
            </h3>
          </z-card-header>
          <z-card-content>
            <div class="flex gap-2" role="group" aria-label="Tema">
              @for (option of themes; track option.value) {
                <button
                  z-button
                  type="button"
                  [zType]="theme.theme() === option.value ? 'default' : 'outline'"
                  [attr.aria-pressed]="theme.theme() === option.value"
                  (click)="theme.select(option.value)"
                >
                  {{ option.label }}
                </button>
              }
            </div>
          </z-card-content>
        </z-card>

        <z-card>
          <z-card-header>
            <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">
              Respaldo y datos
            </h3>
          </z-card-header>
          <z-card-content class="flex flex-col items-start gap-2">
            <a z-button zType="outline" routerLink="/respaldo">Exportar, importar o borrar datos</a>
            <p class="text-muted-foreground text-sm">
              Descarga un respaldo, carga uno o borra los datos de este navegador.
            </p>
          </z-card-content>
        </z-card>

        <z-card>
          <z-card-header>
            <h3 data-slot="card-title" class="font-heading text-base/snug font-medium">Sesión</h3>
          </z-card-header>
          <z-card-content class="flex flex-col items-start gap-2">
            <button z-button type="button" zType="outline" (click)="signOut.open()">
              Cerrar sesión
            </button>
            <p class="text-muted-foreground text-sm">Tus viajes se quedan en este dispositivo.</p>
          </z-card-content>
        </z-card>
      </section>
      <tr-sign-out-dialog #signOut />
    }
  `,
})
export class ProfilePage {
  protected readonly store = inject(ProfileStore);
  protected readonly theme = inject(ThemeStore);
  protected readonly max = TRAVELER_NAME_MAX;
  protected readonly draft = signal<string | null>(null);
  protected readonly nameError = signal<string | null>(null);
  protected readonly saved = signal(false);
  protected readonly themes: readonly { value: ThemeName; label: string }[] = [
    { value: 'daylight', label: 'Claro' },
    { value: 'obsidian', label: 'Oscuro' },
  ];

  protected async rename(event: Event): Promise<void> {
    event.preventDefault();
    const name = this.draft() ?? this.store.profile()?.name ?? '';
    const result = await this.store.rename(name);
    this.nameError.set(result.ok ? null : profileErrorMessage(result.error));
    this.saved.set(result.ok);
    if (result.ok) this.draft.set(null);
  }
}
