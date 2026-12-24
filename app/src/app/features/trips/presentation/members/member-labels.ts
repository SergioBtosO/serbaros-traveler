import type { MemberRole, MemberStatus, PersonalField } from '../../domain/member';

/** «Tipo de integrante» (`D-136`; rol en el legacy, `#mf-role`, l. 4425). Sin efecto funcional en V1 (D-23). */
export const ROLE_LABELS: Readonly<Record<MemberRole, string>> = {
  organizer: 'Organizador',
  traveler: 'Viajero',
  partner: 'Pareja',
  guest: 'Invitado',
};

export const STATUS_LABELS: Readonly<Record<MemberStatus, string>> = {
  confirmed: 'Confirmado',
  pending: 'Pendiente',
  inactive: 'De baja',
};

/** Datos personales (legacy M03, l. 4330–4380). */
export const FIELD_LABELS: Readonly<Record<PersonalField, string>> = {
  birthDate: 'Fecha de nacimiento',
  document: 'Documento',
  city: 'Ciudad',
  country: 'País',
  phone: 'Teléfono',
  email: 'Correo electrónico',
};

export const FIELD_PLACEHOLDERS: Readonly<Record<PersonalField, string>> = {
  birthDate: '',
  document: 'DNI, pasaporte o cédula',
  city: 'Ej. Madrid, Bogotá',
  country: 'Ej. España',
  phone: '+34 600 000 000',
  email: 'nombre@correo.com',
};

/** Tipo de campo HTML y autocompletado de cada dato personal. */
export const FIELD_INPUTS: Readonly<
  Record<PersonalField, { readonly type: string; readonly autocomplete: string }>
> = {
  birthDate: { type: 'date', autocomplete: 'off' },
  document: { type: 'text', autocomplete: 'off' },
  city: { type: 'text', autocomplete: 'off' },
  country: { type: 'text', autocomplete: 'off' },
  phone: { type: 'tel', autocomplete: 'off' },
  email: { type: 'email', autocomplete: 'off' },
};

/**
 * Texto honesto sobre los datos personales (D-23, sustituye a «Solo el Líder ve estos datos», RN-12):
 * dónde se guardan y cuándo salen del dispositivo (D-07).
 */
export const PERSONAL_DATA_NOTICE =
  'Estos datos se guardan solo en este dispositivo. No entran en el respaldo salvo que marques «Incluir datos personales de los integrantes» al exportarlo.';

/** En un viaje de la cuenta (`D-84`): quién los ve, y que ya no son solo de este dispositivo. */
export const ACCOUNT_PERSONAL_DATA_NOTICE =
  'Estos datos se guardan en tu cuenta. Los ve quien administra el viaje y, si tiene cuenta vinculada, cada persona los suyos, con «Editar» o «Mis datos».';

/** Dos iniciales para el avatar (legacy `getInitials`). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}
