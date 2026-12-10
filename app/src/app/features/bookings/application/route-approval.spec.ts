import { ROUTE, TRIP, bookingsHarness } from '../testing/booking-fixtures';
import { ApproveBookingGate, SetGateCheck } from './booking.use-cases';
import { GetBookingsOverviewQuery, WorkspaceInvalidateRouteApproval } from './bookings.queries';
import { BookingsRouteApprovalCommands, BookingsRouteApprovalReader } from './route-approval';

function setup() {
  const h = bookingsHarness();
  const overview = new GetBookingsOverviewQuery(h.workspace, h.routes, h.trips);
  const check = new SetGateCheck(h.workspace);
  const approve = new ApproveBookingGate(h.workspace, h.routes, h.trips, h.ids, h.clock);
  return {
    h,
    reader: new BookingsRouteApprovalReader(overview),
    commands: new BookingsRouteApprovalCommands(check, approve),
    invalidate: new WorkspaceInvalidateRouteApproval(h.workspace),
  };
}

describe('Puerta de Reservas leída desde Agenda y Balance (D-70)', () => {
  it('sin aprobar ni comprobaciones, la ruta está en borrador', async () => {
    const { reader } = setup();
    expect(await reader.isApproved(TRIP)).toBe(false);
  });

  it('solo la comprobación de ruta no basta: hacen falta las tres (misma regla en Agenda y Balance)', async () => {
    const { reader, commands } = setup();
    await commands.toggleGateCheck(TRIP, 'routeApproved', true);
    expect(await reader.isApproved(TRIP)).toBe(false);
    await commands.toggleGateCheck(TRIP, 'budgetApproved', true);
    expect(await reader.isApproved(TRIP)).toBe(false);
    await commands.toggleGateCheck(TRIP, 'membersConfirmed', true);
    expect(await reader.isApproved(TRIP)).toBe(true);
  });

  it('aprobar usa ApproveBookingGate: marca las tres, genera las partidas y queda aprobada', async () => {
    const { reader, commands, h } = setup();
    const result = await commands.approve(TRIP);
    expect(result.ok).toBe(true);
    expect(await reader.isApproved(TRIP)).toBe(true);
    expect((await h.items.listByTrip(TRIP)).length).toBeGreaterThan(0);
    const snap = await reader.gateSnapshot(TRIP);
    expect(snap).toMatchObject({
      routeApproved: true,
      budgetApproved: true,
      membersConfirmed: true,
    });
  });

  it('cambiar la ruta de agenda tras aprobar conserva `approved` y sigue aprobada (D-43)', async () => {
    const { reader, commands, invalidate } = setup();
    await commands.approve(TRIP);
    await invalidate.execute({ tripId: TRIP, routeId: ROUTE });
    expect(await reader.isApproved(TRIP)).toBe(true);
    expect((await reader.gateSnapshot(TRIP))?.routeApproved).toBe(false);
  });
});
