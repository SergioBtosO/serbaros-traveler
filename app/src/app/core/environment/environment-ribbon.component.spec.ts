import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  DeploymentEnvironmentPort,
  type DeploymentEnvironment,
} from './deployment-environment.port';
import { EnvironmentRibbonComponent } from './environment-ribbon.component';

async function render(env: DeploymentEnvironment | null): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    imports: [EnvironmentRibbonComponent],
    providers:
      env === null
        ? []
        : [
            {
              provide: DeploymentEnvironmentPort,
              useValue: { read: async () => env } satisfies DeploymentEnvironmentPort,
            },
          ],
  });
  const fixture = TestBed.createComponent(EnvironmentRibbonComponent);
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const ribbon = (el: HTMLElement) =>
  el.querySelector<HTMLElement>('[data-testid=environment-ribbon]');

describe('EnvironmentRibbonComponent', () => {
  it('development: franja verde con «DEV»', async () => {
    const el = await render('development');
    const r = ribbon(el)!;
    expect(r.dataset['environment']).toBe('development');
    expect(r.getAttribute('aria-label')).toContain('desarrollo');
    expect(r.querySelector('.h-1')!.className).toContain('bg-green-500');
    expect(r.textContent).toContain('DEV');
  });

  it('staging: franja naranja con «STAGING»', async () => {
    const el = await render('staging');
    const r = ribbon(el)!;
    expect(r.querySelector('.h-1')!.className).toContain('bg-orange-500');
    expect(r.textContent).toContain('STAGING');
  });

  it('production: no pinta nada', async () => {
    expect(ribbon(await render('production'))).toBeNull();
  });

  it('sin adaptador: no pinta nada', async () => {
    expect(ribbon(await render(null))).toBeNull();
  });

  it('no captura clics', async () => {
    expect(ribbon(await render('staging'))!.className).toContain('pointer-events-none');
  });
});
