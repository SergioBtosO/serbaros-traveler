import { notificationLink } from './notification-target';

describe('notificationLink (J24, `openNotificationTarget` del legacy)', () => {
  it('reservas y agenda abren su fase del viaje', () => {
    expect(notificationLink('t1', 'booking')).toEqual({
      commands: ['/viajes', 't1', 'reservas'],
      queryParams: {},
    });
    expect(notificationLink('t1', 'agenda')).toEqual({
      commands: ['/viajes', 't1', 'agenda'],
      queryParams: {},
    });
  });

  it('grupos e integrantes abren el Planificador en su sección', () => {
    expect(notificationLink('t1', 'groups')).toEqual({
      commands: ['/viajes', 't1', 'planificador'],
      queryParams: { seccion: 'grupos' },
    });
    expect(notificationLink('t1', 'members')).toEqual({
      commands: ['/viajes', 't1', 'planificador'],
      queryParams: { seccion: 'integrantes' },
    });
  });
});
