/**
 * Contrato público de profile para otras features (DR-07). Solo tipos de lectura.
 * Las features que necesiten el tema (por ejemplo el mapa en S04) lo consumen por aquí.
 */
export type { ThemeName } from './domain/theme';
