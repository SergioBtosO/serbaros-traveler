import { accountErrorMessage } from '@/shared/kernel/application/account-trips';
import type { DomainError } from '@/shared/kernel/domain/domain-error';
import type { GateCheck } from '../domain/booking-gate';
import type { BookingArea } from '../domain/booking-progress';
import type { BookingCategory, BookingStatus } from '../domain/booking-vocabulary';

/** Pastillas de estado (legacy l. 9830). */
export const STATUS_LABELS: Readonly<Record<BookingStatus, string>> = {
  pending: 'Pendiente',
  reserved: 'Reservado',
  paid: 'Pagado',
};

export const STATUS_CLASSES: Readonly<Record<BookingStatus, string>> = {
  pending: 'border-slate-400 text-slate-700 dark:text-slate-300',
  reserved: 'border-amber-500 text-amber-700 dark:text-amber-300',
  paid: 'border-emerald-500 text-emerald-700 dark:text-emerald-300',
};

/** Etiquetas del selector de categoría (legacy l. 4452-4580). */
export const CATEGORY_LABELS: Readonly<Record<BookingCategory, string>> = {
  lodging: 'Alojamiento',
  transport: 'Transporte',
  activities: 'Actividad / Tour',
  food: 'Comida / Restaurante',
  other: 'Otros gastos',
};

/** Encabezado del formulario por categoría. */
export const FORM_HEADINGS: Readonly<Record<BookingCategory, string>> = {
  lodging: 'Reserva de alojamiento',
  transport: 'Reserva de transporte',
  activities: 'Reserva de actividad',
  food: 'Gasto de comida',
  other: 'Otro gasto',
};

export interface AreaCopy {
  readonly tab: string;
  readonly row: string;
  readonly title: string;
  readonly description: string;
  readonly add: string;
}

/** Pestañas y filas por área (RN-45: comida y otros no tienen pestaña). */
export const AREA_COPY: Readonly<Record<BookingArea, AreaCopy>> = {
  lodging: {
    tab: 'Alojamientos',
    row: 'Alojamientos',
    title: 'Reservas de Alojamiento',
    description: 'Hoteles, apartamentos y hostales por parada del itinerario.',
    add: 'Añadir alojamiento',
  },
  transport: {
    tab: 'Transportes',
    row: 'Transportes',
    title: 'Reservas de Transporte',
    description: 'Vuelos, trenes, alquiler de autos y traslados entre paradas.',
    add: 'Añadir transporte',
  },
  activities: {
    tab: 'Actividades',
    row: 'Actividades y Tours',
    title: 'Actividades, Tours y Entradas',
    description: 'Museos, excursiones, restaurantes y seguros del viaje.',
    add: 'Añadir actividad',
  },
};

export interface CheckCopy {
  readonly label: string;
  readonly description: string;
  readonly review: string;
  /** Subruta del espacio del viaje para revisarlo. */
  readonly link: readonly string[];
}

/** Los tres requisitos de la puerta (legacy l. 3028-3110). */
export const CHECK_COPY: Readonly<Record<GateCheck, CheckCopy>> = {
  routeApproved: {
    label: '1. Ruta aprobada',
    description: 'Verifica las paradas, noches y medios de transporte del itinerario.',
    review: 'Revisar ruta',
    link: ['planificador'],
  },
  budgetApproved: {
    label: '2. Presupuesto aprobado',
    description: 'Confirma el presupuesto estimado por persona y grupal antes de reservar.',
    review: 'Revisar presupuesto',
    link: ['planificador', 'presupuesto'],
  },
  membersConfirmed: {
    label: '3. Integrantes confirmados',
    description: 'Asegúrate de tener registrados y confirmados los viajeros que participarán.',
    review: 'Ver integrantes',
    link: ['planificador', 'integrantes'],
  },
};

const MESSAGES: Readonly<Record<string, string>> = {
  TRIP_NOT_FOUND: 'Este viaje ya no existe.',
  BOOKING_ITEM_NOT_FOUND: 'Esa reserva ya no existe: se ha recargado la lista.',
  BOOKING_PAYER_INACTIVE: 'Un integrante dado de baja no puede ser el nuevo pagador.',
  BOOKING_PARTICIPANT_INACTIVE: 'Un integrante dado de baja no puede entrar en un reparto nuevo.',
  BOOKING_NO_ROUTE: 'La ruta de agenda no tiene paradas: añádelas en el Planificador.',
  BOOKING_DATES_REQUIRED:
    'Indica las fechas de inicio y regreso del viaje antes de aprobar para reservas.',
  BOOKINGS_NOT_PERSISTED: 'No se pudieron guardar los cambios en este dispositivo.',
  BOOKINGS_CHANGED_ELSEWHERE:
    'Las reservas cambiaron en otra pestaña o dispositivo. Se han recargado: repite el cambio.',
  BOOKING_TITLE_REQUIRED: 'El nombre o proveedor es obligatorio.',
  BOOKING_TITLE_TOO_LONG: 'El nombre es demasiado largo (máximo 120 caracteres).',
  BOOKING_TEXT_TOO_LONG: 'Algún texto es demasiado largo (máximo 2000 caracteres).',
  BOOKING_COST_NEGATIVE: 'El coste no puede ser negativo.',
  BOOKING_AMOUNT_NOT_POSITIVE: 'El importe del gasto debe ser mayor que 0.',
  BOOKING_PAYER_REQUIRED: 'Indica quién pagó este gasto o elige Fondo común.',
  BOOKING_PARTICIPANTS_REQUIRED: 'Selecciona al menos un integrante para repartir el gasto.',
  BOOKING_SPLIT_INVALID: 'El reparto desigual debe coincidir con los participantes seleccionados.',
  BOOKING_SPLIT_SHARES_INVALID: 'Cada parte debe ser mayor que 0 (máximo 1000).',
  BOOKING_SPLIT_EXACT_INVALID: 'Cada importe del reparto debe ser mayor que 0.',
  BOOKING_SPLIT_SUM_MISMATCH:
    'La suma de los importes del reparto debe coincidir con el total del gasto.',
  BOOKING_RECEIPT_NOT_STORED: 'No se pudo guardar el comprobante en este navegador.',
  FILE_TOO_LARGE: 'El recibo pesa más de 5 MB. Elige uno más ligero.',
  FILE_MIME_NOT_ALLOWED: 'El recibo tiene que ser una imagen JPEG, PNG o WebP, o un PDF.',
  FILE_MIME_MISMATCH: 'El archivo no es del tipo que dice ser. Prueba con otro.',
  FILE_QUOTA_EXCEEDED:
    'No queda espacio en este navegador para el recibo. No se ha borrado nada: exporta un respaldo o quita adjuntos grandes y vuelve a intentarlo.',
  FILE_STORAGE_UNAVAILABLE:
    'No se pudo guardar el recibo en este navegador. No se ha borrado nada.',
  BOOKING_URL_UNSAFE: 'El enlace debe empezar por http:// o https://.',
  DATE_RANGE_END_BEFORE_START: 'La fecha de fin no puede ser anterior a la de inicio.',
  CHECKLIST_TASK_EMPTY: 'Escribe la tarea antes de añadirla.',
  CHECKLIST_TASK_TOO_LONG: 'La tarea es demasiado larga (máximo 120 caracteres).',
};

export const bookingErrorMessage = (error: DomainError): string =>
  MESSAGES[error.code] ?? accountErrorMessage(error) ?? 'No se pudo completar la acción.';
