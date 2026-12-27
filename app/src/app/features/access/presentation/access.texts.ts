import { defineTexts } from '@/shared/i18n/define-texts';

/** «Gestión del viaje» (`D-136`; en inglés, `D-169`). No es el «Tipo de integrante». */
export const ACCESS_ROLE_TEXTS = defineTexts(
  {
    labels: { owner: 'Administra', editor: 'Colabora', viewer: 'Consulta' },
    hints: {
      owner:
        'Decide todo: el viaje, los integrantes, las cuentas y quién entra. Ve los datos personales.',
      editor: 'Cambia rutas, reservas, agenda y gastos. No ve los datos personales de los demás.',
      viewer: 'Lo ve todo menos los datos personales de los demás, y no cambia nada del viaje.',
    },
  },
  {
    labels: { owner: 'Manager', editor: 'Collaborator', viewer: 'Viewer' },
    hints: {
      owner:
        'Decides everything: the trip, the members, the finances and who gets in. Sees personal details.',
      editor:
        'Changes routes, bookings, schedule and expenses. Does not see other people’s personal details.',
      viewer: 'Sees everything except other people’s personal details, and cannot change the trip.',
    },
  },
);

export const INVITATION_CARD_TEXTS = defineTexts(
  {
    opening: 'Abriendo la invitación…',
    invites: (who: string | null, trip: string) => `${who ?? 'Alguien'} te invita a «${trip}»`,
    tripAccess: 'Gestión del viaje:',
    emailNotice:
      'Si aceptas, quien administra el viaje podrá ver el correo de tu cuenta para comprobar que eres tú.',
    expires: (date: string) => `La invitación caduca el ${date}.`,
    accept: 'Aceptar y entrar',
    alreadyIn: 'Ya estás en el viaje',
    linkPending:
      'Quien lo administra tiene que confirmar qué integrante eres. Hasta entonces no verás los datos personales de tu ficha; el resto del viaje, sí.',
    openTrip: 'Abrir el viaje',
    failed: 'No se ha podido abrir',
    invalid: 'Esta invitación ya no vale',
    invalidHint:
      'Puede que haya caducado, que ya se usara o que la retiraran. Pide otra a quien administra el viaje.',
  },
  {
    opening: 'Opening the invitation…',
    invites: (who, trip) => `${who ?? 'Someone'} is inviting you to “${trip}”`,
    tripAccess: 'Trip access:',
    emailNotice:
      'If you accept, the trip manager will be able to see your account email to check that it is you.',
    expires: (date) => `The invitation expires on ${date}.`,
    accept: 'Accept and join',
    alreadyIn: 'You are now in the trip',
    linkPending:
      'The trip manager has to confirm which member you are. Until then you will not see your own personal details, but you can see the rest of the trip.',
    openTrip: 'Open the trip',
    failed: 'It could not be opened',
    invalid: 'This invitation is no longer valid',
    invalidHint:
      'It may have expired, been used already or been withdrawn. Ask the trip manager for a new one.',
  },
);
