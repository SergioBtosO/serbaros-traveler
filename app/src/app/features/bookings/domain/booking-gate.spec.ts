import type { TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import {
  addChecklistTask,
  approveGate,
  invalidateRoute,
  missingChecks,
  newBookingGate,
  removeChecklistTask,
  reopenGate,
  setGateCheck,
  toggleChecklistTask,
} from './booking-gate';

const at = '2026-11-28T10:00:00.000Z' as Instant;
const gate = () => newBookingGate('00000000-0000-4000-8000-000000000001' as TripId, at);

describe('BookingGate', () => {
  it('nace cerrada, sin checks y con las 4 tareas por defecto', () => {
    const g = gate();
    expect(g.approved).toBe(false);
    expect(missingChecks(g)).toEqual(['routeApproved', 'budgetApproved', 'membersConfirmed']);
    expect(g.checklist.map((t) => t.text)).toEqual([
      'Verificar vigencia de pasaportes y visados',
      'Contratar seguro médico de viaje',
      'Activar eSIM / roaming internacional',
      'Confirmar equipaje permitido en vuelos y trenes',
    ]);
    expect(g.meta.version).toBe(1);
  });

  it('D-42: se aprueba sin 3/3 y quedan marcados los tres', () => {
    const partial = setGateCheck(gate(), 'budgetApproved', true);
    expect(missingChecks(partial)).toEqual(['routeApproved', 'membersConfirmed']);
    const approved = approveGate(partial);
    expect(approved.approved).toBe(true);
    expect(missingChecks(approved)).toEqual([]);
  });

  it('RN-46: reabrir no borra checks ni checklist', () => {
    const approved = toggleChecklistTask(approveGate(gate()), 'chk_2');
    const reopened = reopenGate(approved);
    expect(reopened.approved).toBe(false);
    expect(missingChecks(reopened)).toEqual([]);
    expect(reopened.checklist).toEqual(approved.checklist);
  });

  it('D-43: cambiar la ruta solo quita routeApproved', () => {
    const approved = approveGate(gate());
    const invalid = invalidateRoute(approved);
    expect(invalid).toEqual({ ...approved, routeApproved: false });
    expect(invalidateRoute(invalid)).toBe(invalid);
  });

  it('checklist: añadir, marcar y quitar; rechaza el texto vacío', () => {
    const added = addChecklistTask(gate(), 'chk_x', '  Reservar   parking ');
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.value.checklist.at(-1)).toEqual({
      id: 'chk_x',
      text: 'Reservar parking',
      done: false,
    });
    expect(toggleChecklistTask(added.value, 'chk_x').checklist.at(-1)?.done).toBe(true);
    expect(removeChecklistTask(added.value, 'chk_1').checklist).toHaveLength(4);
    const empty = addChecklistTask(gate(), 'chk_y', '   ');
    expect(empty.ok ? null : empty.error.code).toBe('CHECKLIST_TASK_EMPTY');
  });
});
