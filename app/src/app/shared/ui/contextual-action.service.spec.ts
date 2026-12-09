import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ContextualActionService } from './contextual-action.service';

@Component({ standalone: true, template: '' })
class DummyPage {}

describe('ContextualActionService', () => {
  async function setup(initialUrl = '/') {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: DummyPage },
          { path: 'viajes/nuevo', component: DummyPage },
          { path: 'viajes/:tripId/planificador', component: DummyPage },
          { path: 'viajes/:tripId/planificador/resumen', component: DummyPage },
          { path: 'viajes/:tripId/planificador/integrantes', component: DummyPage },
          { path: 'viajes/:tripId/planificador/grupos', component: DummyPage },
          { path: 'viajes/:tripId/planificador/presupuesto', component: DummyPage },
          { path: 'viajes/:tripId/reservas', component: DummyPage },
          { path: 'viajes/:tripId/agenda', component: DummyPage },
          { path: 'viajes/:tripId/balance', component: DummyPage },
          { path: 'finanzas', component: DummyPage },
        ]),
      ],
    });
    const router = TestBed.inject(Router);
    const service = TestBed.inject(ContextualActionService);
    await router.navigateByUrl(initialUrl);
    return { router, service };
  }

  it('en Mis viajes devuelve «Nuevo viaje» e isTripsList es true', async () => {
    const { service } = await setup('/');
    expect(service.isTripsList()).toBe(true);
    expect(service.action()?.label).toBe('Nuevo viaje');
  });

  it('en Planificador Resumen y Rutas devuelve «Parada»', async () => {
    const { router, service } = await setup('/viajes/t1/planificador/resumen');
    expect(service.isTripsList()).toBe(false);
    expect(service.scope()).toBe('planner-summary');
    expect(service.action()?.label).toBe('Parada');

    await router.navigateByUrl('/viajes/t1/planificador');
    expect(service.scope()).toBe('planner-routes');
    expect(service.action()?.label).toBe('Parada');
  });

  it('en Presupuesto y vistas globales secundarias devuelve null', async () => {
    const { router, service } = await setup('/viajes/t1/planificador/presupuesto');
    expect(service.action()).toBeNull();

    await router.navigateByUrl('/finanzas');
    expect(service.action()).toBeNull();
  });

  it('respeta la acción registrada por subpestaña y la limpia al desregistrar', async () => {
    const { service } = await setup('/viajes/t1/reservas');
    let called = 0;
    const cleanup = service.register({
      scope: 'bookings',
      label: 'Alojamiento',
      disabled: false,
      action: () => {
        called += 1;
      },
    });
    expect(service.action()?.label).toBe('Alojamiento');
    expect(service.trigger()).toBe(true);
    expect(called).toBe(1);

    cleanup();
    expect(service.action()).toBeNull();
    expect(service.trigger()).toBe(false);
  });

  it('no dispara la acción cuando está deshabilitada', async () => {
    const { service } = await setup('/viajes/t1/balance');
    let called = 0;
    service.register({
      scope: 'balance',
      label: 'Pago',
      disabled: true,
      action: () => {
        called += 1;
      },
    });
    expect(service.trigger()).toBe(false);
    expect(called).toBe(0);
  });
});
