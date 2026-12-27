import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ZardAvatarComponent } from '@/shared/components/avatar';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardImports } from '@/shared/components/card';
import { ZardInputComponent } from '@/shared/components/input';
import { AppVersionPort, type AppVersionSnapshot } from '@/shared/kernel/application/app-version';
import { RenameTraveler } from '../application/rename-traveler.use-case';
import { TRAVELER_NAME_MAX } from '../domain/traveler-profile';
import type { ThemeName } from '../domain/theme';
import { AccountStore } from './account.store';
import { ProfileStore } from './profile.store';
import { profileErrorMessage } from './profile-messages';
import { SignOutDialogComponent } from './sign-out-dialog.component';
import { ThemeStore } from './theme.store';
import { COMMON_TEXTS } from '@/shared/i18n/common.texts';
import { LanguageSelectComponent } from './language-select.component';
import { LanguageStore } from './language.store';
import { LANGUAGE_TEXTS } from './language.texts';
import { PROFILE_TEXTS } from './profile.texts';
import { THEME_TEXTS } from './theme.texts';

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
    LanguageSelectComponent,
    ...ZardCardImports,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile.page.html',
})
export class ProfilePage implements OnInit {
  protected readonly t = PROFILE_TEXTS();
  protected readonly common = COMMON_TEXTS();
  protected readonly themeTexts = THEME_TEXTS();
  protected readonly languageTexts = LANGUAGE_TEXTS();
  protected readonly language = inject(LanguageStore);
  protected readonly store = inject(ProfileStore);
  protected readonly account = inject(AccountStore);
  protected readonly theme = inject(ThemeStore);
  private readonly renameTraveler = inject(RenameTraveler);
  private readonly versionPort = inject(AppVersionPort, { optional: true });
  protected readonly appVersion = '0.1.0';
  protected readonly versionInfo = signal<AppVersionSnapshot | null>(null);
  protected readonly checkingUpdate = signal(false);
  protected readonly updateStatus = signal('');
  protected readonly max = TRAVELER_NAME_MAX;
  protected readonly draft = signal<string | null>(null);
  protected readonly nameError = signal<string | null>(null);
  protected readonly saved = signal(false);
  protected readonly themes: readonly { value: ThemeName; label: string }[] = [
    { value: 'daylight', label: this.themeTexts.light },
    { value: 'obsidian', label: this.themeTexts.dark },
  ];

  ngOnInit(): void {
    if (this.versionPort) {
      void this.versionPort.readVersion().then((info) => this.versionInfo.set(info));
    }
  }

  protected async checkUpdate(): Promise<void> {
    if (!this.versionPort || this.checkingUpdate()) return;
    this.checkingUpdate.set(true);
    this.updateStatus.set('');
    try {
      const found = await this.versionPort.checkForUpdate();
      this.versionInfo.set(await this.versionPort.readVersion());
      this.updateStatus.set(found ? this.t.updateFound : this.t.upToDate);
    } finally {
      this.checkingUpdate.set(false);
    }
  }

  protected async rename(event: Event): Promise<void> {
    event.preventDefault();
    const name = this.draft() ?? this.store.profile()?.name ?? '';
    this.saved.set(false);
    // Primero la cuenta: si falla, el nombre no queda distinto en cada sitio.
    const account = this.account.signedIn() ? await this.account.rename(name) : null;
    const result =
      account && !account.ok ? account : await this.store.rename(name, this.renameTraveler);
    this.nameError.set(result.ok ? null : profileErrorMessage(result.error));
    this.saved.set(result.ok);
    if (result.ok) this.draft.set(null);
  }
}
