import type { UploadBundle, UploadItem } from './upload-bundle';

/** Pantalla del viaje donde se arregla. */
export type UploadSection = 'integrantes' | 'planificador' | 'reservas' | 'agenda' | 'balance';

/** Algo que la persona tiene que arreglar antes de subir. */
export interface UploadProblem {
  readonly text: string;
  readonly section: UploadSection | null;
}

export interface CheckedUpload<B extends UploadBundle> {
  readonly bundle: B;
  /** Lo que se ha quitado de la copia que se sube. No cambia ningún saldo, y el original sigue igual. */
  readonly corrections: readonly string[];
  readonly problems: readonly UploadProblem[];
}

/** Topes de la API que la Beta no tenía (`D-104`, `D-110`; 09, §6). */
const COUNTS = { stops: 100, origins: 50, groups: 50, tasks: 200, countries: 300, each: 2000 };
const ACTIVE_MEMBERS = 99;
const ALL_MEMBERS = 500;
const NIGHTS = 3650;
const ROUTE_NAME = 40;
const TITLE = 120;
const CONTRIBUTION_METHOD = 40;
const CONTRIBUTION_NOTES = 200;
const NAME = 200;
const TEXT = 2000;
const LONG_TEXT = 10_000;
/** 5 MB, contando los bytes que se envían. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Bytes de un texto en UTF-8. */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

const characters = (text: string): number => [...text].length;
const named = (what: string, name: string) => (name.trim() ? `${what} «${short(name)}»` : what);
const short = (text: string) =>
  characters(text) > 40 ? `${[...text].slice(0, 40).join('')}…` : text;
const format = (value: number) => value.toLocaleString('es-ES', { useGrouping: true });

/**
 * Prepara la copia que se sube (03, §5). Arregla lo que hoy la app ya ignora, que no mueve ningún saldo, y
 * señala lo que no se puede arreglar sin decidir por la persona o no cabe en el servidor: nada se recorta.
 */
export function checkUpload<B extends UploadBundle>(original: B, bytes: number): CheckedUpload<B> {
  const problems: UploadProblem[] = [];
  const corrections: string[] = [];
  const members = new Set(original.trip.members.map((member) => member.id));
  const problem = (section: UploadSection | null, text: string) => problems.push({ section, text });

  const bookingItems = original.bookingItems.map((item) => {
    const fixed = fixItem(item, members, corrections);
    if (item.split.kind !== 'equal' && fixed.participants !== item.participants) {
      problem(
        'reservas',
        `${named('La reserva', item.title)} tiene un reparto desigual con alguien que ya no está en el viaje. Corrige el reparto.`,
      );
    }
    if (item.startDate && item.endDate && item.endDate < item.startDate) {
      problem('reservas', `${named('La reserva', item.title)} termina antes de empezar.`);
    }
    return fixed;
  });
  const lostPayments = original.payments.filter(
    ({ from, to }) => !members.has(from) || !members.has(to) || from === to,
  );
  for (const { date } of lostPayments) {
    problem(
      'balance',
      `El pago del ${date} es de alguien que ya no está en el viaje. Cuenta para la otra persona: bórralo o regístralo de nuevo.`,
    );
  }
  const lostContributions = (original.commonFund?.contributions ?? []).filter(
    ({ memberId }) => !members.has(memberId),
  ).length;
  if (lostContributions) {
    problem(
      'balance',
      `${lostContributions === 1 ? 'Un aporte al fondo es' : `${lostContributions} aportes al fondo son`} de alguien que ya no está en el viaje. Decide qué hacer con ${lostContributions === 1 ? 'él' : 'ellos'} en el Balance.`,
    );
  }

  checkCounts(original, problem);
  checkTexts(original, problem);
  if (bytes > MAX_UPLOAD_BYTES) {
    problem(
      null,
      'El viaje ocupa más de 5 MB. Acorta las notas o las reseñas más largas para poder subirlo.',
    );
  }
  return { bundle: { ...original, bookingItems }, corrections, problems };
}

function fixItem<I extends UploadItem>(item: I, members: ReadonlySet<string>, notes: string[]): I {
  let fixed = item;
  const memberIds = [...new Set(item.participants.memberIds)].filter((id) => members.has(id));
  if (memberIds.length !== item.participants.memberIds.length) {
    fixed = { ...fixed, participants: { ...item.participants, memberIds } };
    notes.push(
      `${named('La reserva', item.title)}: se quita un participante que no está en el viaje.`,
    );
  }
  const { payer, appliedRate, cost } = item;
  if (payer.kind === 'member' && !members.has(payer.memberId ?? '')) {
    fixed = { ...fixed, payer: { kind: 'none' } };
    notes.push(
      `${named('La reserva', item.title)}: queda sin pagador, porque quien pagó no está en el viaje.`,
    );
  }
  if (appliedRate && (appliedRate.from !== cost.currency || appliedRate.to !== 'EUR')) {
    // La app ya ignora esa tasa: sin ella significa lo mismo.
    fixed = { ...fixed, appliedRate: null };
  }
  return fixed;
}

type Report = (section: UploadSection | null, text: string) => void;

function checkCounts(bundle: UploadBundle, report: Report): void {
  const { trip, plan } = bundle;
  const limit = (section: UploadSection, what: string, count: number, max: number) => {
    if (count > max) report(section, `${what}: ${format(count)}. El máximo es ${format(max)}.`);
  };
  const active = trip.members.filter((member) => member.status !== 'inactive').length;
  limit('integrantes', 'Integrantes', active, ACTIVE_MEMBERS);
  limit('integrantes', 'Integrantes con las bajas', trip.members.length, ALL_MEMBERS);
  limit('planificador', 'Orígenes', trip.origins.length, COUNTS.origins);
  limit('balance', 'Grupos', trip.groups.length, COUNTS.groups);
  for (const route of plan.routes) {
    limit(
      'planificador',
      named('Paradas de la ruta', route.name),
      route.stops.length,
      COUNTS.stops,
    );
    for (const { place, nights } of route.stops) {
      limit('planificador', named('Noches en', place.name), nights, NIGHTS);
    }
  }
  limit('planificador', 'Países pintados', plan.paintedCountries.length, COUNTS.countries);
  limit('reservas', 'Tareas', bundle.bookingGate.checklist.length, COUNTS.tasks);
  limit('reservas', 'Reservas y gastos', bundle.bookingItems.length, COUNTS.each);
  limit('agenda', 'Entradas de la agenda', bundle.agendaEntries.length, COUNTS.each);
  limit('agenda', 'Experiencias', bundle.experiences.length, COUNTS.each);
  limit('balance', 'Pagos', bundle.payments.length, COUNTS.each);
  limit('balance', 'Aportes al fondo', bundle.commonFund?.contributions.length ?? 0, COUNTS.each);
}

function checkTexts(bundle: UploadBundle, report: Report): void {
  const { trip, plan } = bundle;
  const fits = (section: UploadSection, what: string, text: string, max: number) => {
    const length = characters(text);
    if (length > max) {
      report(section, `${what}: ${format(length)} caracteres. El máximo es ${format(max)}.`);
    }
  };
  fits('planificador', 'El título del viaje', trip.definition.title, NAME);
  for (const member of trip.members) {
    fits('integrantes', named('El nombre de', member.name), member.name, NAME);
    fits('integrantes', named('El regreso de', member.name), member.itinerary.returnTo, TEXT);
  }
  for (const { memberId, data } of bundle.personalData) {
    const name = trip.members.find((member) => member.id === memberId)?.name ?? '';
    for (const value of Object.values(data)) {
      fits('integrantes', named('Un dato personal de', name), value ?? '', NAME);
    }
  }
  for (const origin of trip.origins) {
    fits('planificador', named('El origen', origin.name), origin.name, NAME);
    fits('planificador', named('El país del origen', origin.name), origin.countryName, NAME);
  }
  for (const group of trip.groups) fits('balance', named('El grupo', group.name), group.name, NAME);
  for (const route of plan.routes) {
    fits('planificador', named('La ruta', route.name), route.name, ROUTE_NAME);
  }
  for (const { text } of bundle.bookingGate.checklist) {
    fits('reservas', named('La tarea', text), text, TITLE);
  }
  for (const { method, notes } of bundle.commonFund?.contributions ?? []) {
    fits('balance', 'El medio de un aporte al fondo', method, CONTRIBUTION_METHOD);
    fits('balance', 'Las notas de un aporte al fondo', notes, CONTRIBUTION_NOTES);
  }
  for (const { place } of plan.routes.flatMap((route) => route.stops)) {
    fits('planificador', named('La parada', place.name), place.name, NAME);
  }
  for (const item of bundle.bookingItems) {
    fits('reservas', named('El título de la reserva', item.title), item.title, TITLE);
    fits('reservas', named('El lugar de', item.title), item.location, TEXT);
    fits('reservas', named('El localizador de', item.title), item.code, TEXT);
    fits('reservas', named('Las notas de', item.title), item.notes, TEXT);
  }
  for (const entry of bundle.agendaEntries) {
    fits('agenda', named('El título de', entry.title), entry.title, NAME);
    fits('agenda', named('El lugar de', entry.title), entry.location, TEXT);
    fits('agenda', named('Las notas de', entry.title), entry.notes, LONG_TEXT);
  }
  for (const { review } of bundle.experiences) fits('agenda', 'Una reseña', review, LONG_TEXT);
  for (const { date, notes } of bundle.payments) {
    fits('balance', `Las notas del pago del ${date}`, notes, TEXT);
  }
}

/** Lo que la persona deja subir (`D-143`). */
export interface UploadChoices {
  readonly personalData: boolean;
  readonly codes: boolean;
  /** Portada, recibos y fotos. */
  readonly attachments: boolean;
}

export function applyChoices<B extends UploadBundle>(bundle: B, choices: UploadChoices): B {
  return {
    ...bundle,
    personalData: choices.personalData ? bundle.personalData : [],
    bookingItems: choices.codes
      ? bundle.bookingItems
      : bundle.bookingItems.map((item) => ({ ...item, code: '' })),
  };
}
