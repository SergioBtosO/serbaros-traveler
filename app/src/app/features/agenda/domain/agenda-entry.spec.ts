import { newMetadata } from '@/shared/kernel/domain/entity-metadata';
import type { AgendaEntryId, TripId } from '@/shared/kernel/domain/ids';
import type { Instant } from '@/shared/kernel/domain/time';
import {
  createAgendaEntry,
  parseLocalTime,
  reviseAgendaEntry,
  type AgendaEntryDraft,
} from './agenda-entry';

const META = newMetadata('2026-11-28T10:00:00.000Z' as Instant);
const draft: AgendaEntryDraft = {
  date: '2027-06-02',
  time: '10:00',
  type: 'activity',
  title: '  Museo   do Azulejo ',
  location: ' Lisboa ',
  notes: ' Llevar entradas ',
};
const create = (patch: Partial<AgendaEntryDraft> = {}) =>
  createAgendaEntry('e1' as AgendaEntryId, 't1' as TripId, { ...draft, ...patch }, META);

describe('AgendaEntry (RN-48)', () => {
  it('limpia los textos y guarda fecha, hora y tipo', () => {
    const result = create();
    expect(result.ok && result.value).toMatchObject({
      date: '2027-06-02',
      time: '10:00',
      type: 'activity',
      title: 'Museo do Azulejo',
      location: 'Lisboa',
      notes: 'Llevar entradas',
    });
  });

  it.each([
    [{ title: '   ' }, 'AGENDA_ENTRY_TITLE_REQUIRED'],
    [{ date: '' }, 'AGENDA_ENTRY_DATE_INVALID'],
    [{ date: '2027-02-30' }, 'AGENDA_ENTRY_DATE_INVALID'],
    [{ time: '25:00' }, 'AGENDA_ENTRY_TIME_INVALID'],
    [{ type: 'party' }, 'AGENDA_ENTRY_TYPE_INVALID'],
  ])('rechaza %o con %s', (patch, code) => {
    const result = create(patch);
    expect(!result.ok && result.error.code).toBe(code);
  });

  it('la hora vacía es «sin hora»', () => {
    const result = create({ time: '' });
    expect(result.ok && result.value.time).toBeNull();
  });

  it('editar conserva id, viaje y metadatos', () => {
    const created = create();
    if (!created.ok) throw new Error('fixture');
    const revised = reviseAgendaEntry(created.value, { ...draft, title: 'Cena', type: 'food' });
    expect(revised.ok && revised.value).toMatchObject({
      id: 'e1',
      tripId: 't1',
      title: 'Cena',
      type: 'food',
      meta: META,
    });
  });

  it.each(['00:00', '09:05', '23:59'])('acepta la hora %s', (value) =>
    expect(parseLocalTime(value)).toBe(value),
  );
  it.each(['9:05', '24:00', '12:60', '12:00:00'])('rechaza la hora %s', (value) =>
    expect(parseLocalTime(value)).toBeNull(),
  );
});
