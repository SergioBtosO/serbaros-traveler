import { activeLocale } from './language';
import { defineTexts } from './define-texts';

const SHORT = defineTexts(
  { date: (iso: string) => iso.split('-').reverse().join('/') },
  {
    // «12/04/2027» es abril o diciembre según quien lo lea en inglés (`D-168`).
    date: (iso) =>
      new Intl.DateTimeFormat(activeLocale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(
        new Date(`${iso}T00:00:00Z`),
      ),
  },
);

/** Un día del viaje (`AAAA-MM-DD`): «12/04/2027» en español, «12 Apr 2027» en inglés. */
export const shortDate = (iso: string): string => SHORT().date(iso);
