import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmDialogComponent } from '@/shared/ui/confirm-dialog.component';
import { AccountStore } from './account.store';
import { ProfileStore } from './profile.store';
import { WELCOME_PATH } from './traveler.guards';

/**
 * Confirmación de «Cerrar sesión» (D-20, D-21), con el texto del legacy. La usan el menú del
 * Viajero en la cabecera y la página de perfil: `<tr-sign-out-dialog #signOut />` y `signOut.open()`.
 */
@Component({
  selector: 'tr-sign-out-dialog',
  imports: [ConfirmDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <tr-confirm-dialog
      [(visible)]="visible"
      title="¿Cerrar sesión?"
      [description]="description()"
      confirmLabel="Cerrar sesión"
      (confirmed)="signOut()"
    />
  `,
})
export class SignOutDialogComponent {
  private readonly store = inject(ProfileStore);
  private readonly router = inject(Router);
  private readonly account = inject(AccountStore);
  protected readonly description = computed(() =>
    this.account.hasAccount()
      ? 'Los viajes de tu cuenta siguen en ella y los verás al volver a entrar. Los que guardaste solo en este dispositivo se quedan aquí.'
      : 'Tus viajes se quedan guardados en este dispositivo. Para volver a entrar solo tendrás que escribir tu nombre.',
  );
  protected readonly visible = signal(false);

  open(): void {
    this.visible.set(true);
  }

  protected async signOut(): Promise<void> {
    const withAccount = this.account.hasAccount();
    const result = await this.store.signOut();
    // La cuenta se cierra aunque el perfil no se pudiera borrar: en un equipo compartido es lo que importa.
    if (withAccount) return this.account.leave();
    if (result.ok) await this.router.navigateByUrl(WELCOME_PATH);
  }
}
