import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { LanguageSettings } from '../application/language-settings';
import { FixedLanguageSwitch, InMemoryLanguageStore } from '../testing/language-doubles';
import { LanguageSelectComponent } from './language-select.component';
import { LanguageSuggestionComponent } from './language-suggestion.component';
import { LanguageStore, PAGE_RELOAD } from './language.store';

@Component({
  imports: [LanguageSelectComponent, LanguageSuggestionComponent],
  template: `<tr-language-suggestion /><tr-language-select />`,
})
class HostComponent {}

interface Options {
  readonly enabled?: boolean | null;
  readonly page?: 'es' | 'en';
  readonly browser?: string;
  readonly store?: InMemoryLanguageStore;
}

async function render({ enabled = true, page = 'es', browser = 'es-CO', store }: Options = {}) {
  document.documentElement.lang = page;
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(browser);
  const saved = store ?? new InMemoryLanguageStore(page === 'en' ? 'en' : null);
  const reload = vi.fn();
  TestBed.configureTestingModule({
    imports: [HostComponent],
    providers: [
      {
        provide: LanguageSettings,
        useValue: new LanguageSettings(saved, new FixedLanguageSwitch(enabled)),
      },
      LanguageStore,
      { provide: PAGE_RELOAD, useValue: reload },
    ],
  });
  const fixture = TestBed.createComponent(HostComponent);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const find = (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const click = async (scope: string, name: string) => {
    const buttons = [...(find(scope)?.querySelectorAll('button') ?? [])];
    buttons.find((b) => b.textContent?.trim() === name)?.click();
    await fixture.whenStable();
  };
  return { root, find, click, saved, reload };
}

describe('selector de idioma', () => {
  afterEach(() => {
    document.documentElement.lang = '';
    vi.restoreAllMocks();
  });

  it('marca el idioma activo y, al elegir otro, lo guarda y recarga', async () => {
    const { find, click, saved, reload } = await render();
    const pressed = find('language')?.querySelector('[aria-pressed="true"]');
    expect(pressed?.textContent?.trim()).toBe('Español');
    await click('language', 'English');
    expect(saved.value).toBe('en');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('si no se puede guardar, avisa y no recarga', async () => {
    const { root, click, reload } = await render({ store: new InMemoryLanguageStore(null, true) });
    await click('language', 'English');
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('No se pudo guardar');
    expect(reload).not.toHaveBeenCalled();
  });

  it('con el interruptor apagado no aparece nada', async () => {
    const { find, reload } = await render({ enabled: false, browser: 'en-US' });
    expect([find('language'), find('language-suggestion')]).toEqual([null, null]);
    expect(reload).not.toHaveBeenCalled();
  });

  it('si el despliegue lo apaga, quien estaba en inglés vuelve al español', async () => {
    const { saved, reload } = await render({ enabled: false, page: 'en' });
    expect(saved.value).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('sugiere inglés a un navegador en inglés, hasta que elige', async () => {
    const { find, click, saved, reload } = await render({ browser: 'en-US' });
    expect(find('language-suggestion')?.textContent).toContain('available in English');
    await click('language-suggestion', 'Español');
    expect(find('language-suggestion')).toBeNull();
    expect(saved.value).toBe('es');
    expect(reload).not.toHaveBeenCalled();
  });

  it('no sugiere nada a un navegador en español o en un idioma que no hay', async () => {
    expect((await render({ browser: 'es-CO' })).find('language-suggestion')).toBeNull();
    TestBed.resetTestingModule();
    expect((await render({ browser: 'fr-FR' })).find('language-suggestion')).toBeNull();
  });
});
