import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideZard } from '@/shared/core/provider/providezard';
import { provideProfileFeature } from '@/features/profile/profile.providers';
import { App } from './app';
import { routes } from './app.routes';

describe('App (shell)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideZard(), provideProfileFeature()],
    }).compileComponents();
  });

  it('pinta la navegación principal con las seis secciones', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const nav = fixture.nativeElement.querySelector(
      'nav[aria-label="Navegación principal"]',
    ) as HTMLElement;
    const labels = [...nav.querySelectorAll('a')].map((a) => a.textContent?.trim());
    expect(labels).toEqual(['Inicio', 'Planner', 'Reservas', 'Agenda', 'Balance', 'Perfil']);
  });

  it('incluye el botón de tema y el menú del Viajero', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('tr-theme-toggle button')?.getAttribute('aria-label')).toBe(
      'Cambiar a tema claro',
    );
    expect(el.textContent).toContain('Viajero');
  });
});
