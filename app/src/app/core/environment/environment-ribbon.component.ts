import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  DeploymentEnvironmentPort,
  type DeploymentEnvironment,
} from './deployment-environment.port';
import { APP_NOTICE_TEXTS } from '../app-notices.texts';

const RIBBONS: Partial<Record<DeploymentEnvironment, { label: string; color: string }>> = {
  development: { label: 'DEV', color: 'bg-green-500' },
  staging: { label: 'STAGING', color: 'bg-orange-500' },
};

/**
 * Franja superior que identifica los entornos que no son production: verde en development y naranja
 * en staging. En production (o si no se sabe el entorno) no pinta nada. No captura clics.
 */
@Component({
  selector: 'tr-environment-ribbon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ribbon(); as r) {
      <div
        role="note"
        [attr.aria-label]="r.notice"
        class="pointer-events-none fixed inset-x-0 top-0 z-[100]"
        data-testid="environment-ribbon"
        [attr.data-environment]="environment()"
      >
        <div class="h-1 w-full" [class]="r.color"></div>
        <span
          class="absolute start-1/2 top-1 -translate-x-1/2 rounded-b px-2 text-[10px] leading-4 font-bold tracking-wider text-white"
          [class]="r.color"
          aria-hidden="true"
          >{{ r.label }}</span
        >
      </div>
    }
  `,
})
export class EnvironmentRibbonComponent {
  private readonly port = inject(DeploymentEnvironmentPort, { optional: true });
  protected readonly environment = signal<DeploymentEnvironment>('production');
  protected readonly ribbon = computed(() => {
    const environment = this.environment();
    const ribbon = RIBBONS[environment];
    if (!ribbon || environment === 'production') return null;
    const t = APP_NOTICE_TEXTS();
    return { ...ribbon, notice: t.environment(t.environments[environment]) };
  });

  constructor() {
    void this.port?.read().then((env) => this.environment.set(env));
  }
}
