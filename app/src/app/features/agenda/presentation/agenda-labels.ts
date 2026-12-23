import { accountErrorMessage } from '@/shared/kernel/application/account-trips';
import {
  FILE_STORAGE_ERROR_CODES,
  fileStorageErrorMessage,
} from '@/shared/kernel/application/file-storage-errors';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { LocalDate } from '@/shared/kernel/domain/time';
import type { TransportMode } from '@/shared/kernel/domain/transport-mode';
import type { AgendaEntryType } from '../domain/agenda-entry';
import type {
  ScheduleItem,
  ScheduleItemCategory,
  ScheduleWarning,
} from '../domain/schedule-builder';

/** Textos de la agenda (legacy `AGENDA_TYPE_META`, `TRANSPORT_MODES`). Solo presentación. */

export const ENTRY_TYPE_LABELS: Record<AgendaEntryType, string> = {
  activity: 'Actividad',
  food: 'Comida',
  lodging: 'Alojamiento',
  transport: 'Trayecto',
  note: 'Nota',
};

export const CATEGORY_LABELS: Record<ScheduleItemCategory, string> = {
  ...ENTRY_TYPE_LABELS,
  other: 'Otro',
};

export const TRANSPORT_LABELS: Record<TransportMode, string> = {
  plane: 'Avión',
  train: 'Tren',
  bus: 'Autobús',
  car: 'Automóvil',
  moto: 'Moto',
  walk: 'A pie',
  ship: 'Barco',
};

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  reserved: 'Reservado',
  paid: 'Pagado',
};

/** Colores de las franjas por destino (posición de la parada en la ruta). */
/** Tonos 700: el texto blanco de la franja supera 4,5:1 (WCAG 1.4.3). */
export const STOP_COLORS = ['#0369a1', '#b45309', '#047857', '#7e22ce', '#b91c1c', '#0f766e'];
export const stopColor = (index: number): string => STOP_COLORS[index % STOP_COLORS.length]!;

export function itemTitle(item: ScheduleItem, stopName: string | null): string {
  switch (item.kind) {
    case 'leg':
      return `${item.fromStopName ?? ''} → ${stopName ?? ''}`;
    case 'night':
      return item.bookingTitle ?? `Alojamiento en ${stopName ?? 'la parada'}`;
    default:
      return item.title;
  }
}

export function itemSubtitle(item: ScheduleItem): string {
  const parts: string[] = [];
  if (item.kind === 'leg' && item.transport) parts.push(TRANSPORT_LABELS[item.transport]);
  if (item.kind === 'leg' && item.bookingTitle) parts.push(item.bookingTitle);
  if (item.kind === 'night' && item.nightIndex !== null) {
    parts.push(item.nightIndex === 0 ? 'Check-in' : 'Noche de estancia');
    parts.push(`Noche ${item.nightIndex + 1} de ${item.nights}`);
  }
  if (item.kind === 'booking' || item.kind === 'entry') parts.push(CATEGORY_LABELS[item.category]);
  if (item.location) parts.push(item.location);
  if (item.bookingStatus)
    parts.push(BOOKING_STATUS_LABELS[item.bookingStatus] ?? item.bookingStatus);
  return parts.join(' · ');
}

const LONG = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const SHORT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const MONTH = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const WEEKDAY = new Intl.DateTimeFormat('es-ES', { weekday: 'short', timeZone: 'UTC' });

/** Las `LocalDate` se formatean en UTC: es la fecha de negocio, sin desplazarla por la zona. */
const utc = (date: LocalDate) => new Date(`${date}T00:00:00Z`);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const longDate = (date: LocalDate) => capital(LONG.format(utc(date)));
export const shortDate = (date: LocalDate) => SHORT.format(utc(date)).replace('.', '');
export const monthTitle = (date: LocalDate) => capital(MONTH.format(utc(date)));
export const weekdayShort = (date: LocalDate) => WEEKDAY.format(utc(date)).replace('.', '');
export const dayOfMonth = (date: LocalDate) => Number(date.slice(8, 10));

export function warningMessage(warning: ScheduleWarning): string {
  switch (warning.kind) {
    case 'no-start-date':
      return 'El viaje no tiene fecha de inicio: el calendario empieza hoy.';
    case 'past-return':
      return `Las noches de la ruta acaban el ${shortDate(warning.departure)}, ${warning.extraDays} ${
        warning.extraDays === 1 ? 'día' : 'días'
      } después de la fecha de regreso (${shortDate(warning.returnDate)}). Revisa las noches o las fechas.`;
    case 'location-fallback':
      return `«${warning.title}» no tiene parada asignada: se ha colocado en ${warning.stopName} por su ubicación. Revísala en Reservas.`;
    case 'unplaced-booking':
      return `«${warning.title}» no corresponde a ninguna parada de la ruta de agenda y no sale en el calendario. Revísala en Reservas.`;
  }
}

const ERRORS: Record<string, string> = {
  AGENDA_ENTRY_TITLE_REQUIRED: 'Escribe un título.',
  AGENDA_ENTRY_DATE_INVALID: 'Elige una fecha válida.',
  AGENDA_ENTRY_TIME_INVALID: 'Escribe la hora como HH:MM.',
  AGENDA_ENTRY_TYPE_INVALID: 'Elige un tipo.',
  AGENDA_ENTRY_NOT_FOUND: 'La entrada ya no existe.',
  AGENDA_CHANGED_ELSEWHERE:
    'La agenda cambió en otra pestaña o dispositivo. Recarga para ver lo último.',
  AGENDA_NOT_PERSISTED: 'No se pudo guardar en el dispositivo.',
  EXPERIENCE_RATING_INVALID: 'La nota va de 1 a 5 estrellas.',
  PHOTO_NOT_STORED: 'No se pudo guardar la foto en el dispositivo. No se ha borrado nada.',
  // Fallos de adjuntos (ADR-017): el texto es el del kernel, común a portadas, fotos y recibos.
  ...Object.fromEntries(
    FILE_STORAGE_ERROR_CODES.map((code) => [code, fileStorageErrorMessage(code, 'photo')]),
  ),
};

export const agendaErrorMessage = (error: DomainError): string =>
  ERRORS[error.code] ?? accountErrorMessage(error) ?? 'No se pudo completar la acción.';
