/**
 * Tablas de tarifas del legacy (versión `legacy-2026-11`, l. 5304–5433), en EUR enteros por persona:
 * hospedaje por noche y comida por día según el estilo (RN-33), y tramos conocidos en estilo «mid».
 * Datos públicos de precios orientativos; las claves son nombres normalizados (sin tildes, minúsculas).
 */
export interface TierTable {
  readonly budget: number;
  readonly mid: number;
  readonly comfort: number;
}
export interface NightlyTable {
  readonly lodging: TierTable;
  readonly food: TierTable;
  readonly note?: string;
}

export const RATE_TABLES_VERSION = 'legacy-2026-11';

/** Tarifas por ciudad (legacy `CITY_NIGHTLY_RATES_EUR`). */
export const CITY_NIGHTLY_EUR: Readonly<Record<string, NightlyTable>> = {
  medellin: {
    lodging: { budget: 16, mid: 36, comfort: 75 },
    food: { budget: 12, mid: 22, comfort: 40 },
    note: 'El Poblado/Laureles • Hotel + 3 comidas',
  },
  madrid: {
    lodging: { budget: 40, mid: 85, comfort: 165 },
    food: { budget: 22, mid: 40, comfort: 70 },
    note: 'Centro/Malasaña • Hotel + tapas/menú',
  },
  bruselas: {
    lodging: { budget: 42, mid: 90, comfort: 170 },
    food: { budget: 23, mid: 45, comfort: 75 },
    note: 'Grand Place/Ixelles • Hotel + gastronomía belga',
  },
  amsterdam: {
    lodging: { budget: 55, mid: 118, comfort: 225 },
    food: { budget: 27, mid: 50, comfort: 85 },
    note: 'Anillo de canales • Hotel + comidas',
  },
  berlin: {
    lodging: { budget: 36, mid: 80, comfort: 155 },
    food: { budget: 22, mid: 40, comfort: 70 },
    note: 'Mitte/Kreuzberg • Hotel + restaurantes',
  },
  varsovia: {
    lodging: { budget: 25, mid: 54, comfort: 105 },
    food: { budget: 15, mid: 28, comfort: 50 },
    note: 'Śródmieście • Excelente tarifa de hotel y comida',
  },
  cracovia: {
    lodging: { budget: 22, mid: 49, comfort: 98 },
    food: { budget: 14, mid: 26, comfort: 47 },
    note: 'Stare Miasto/Kazimierz • Hotel + restaurantes',
  },
  praga: {
    lodging: { budget: 28, mid: 63, comfort: 125 },
    food: { budget: 17, mid: 32, comfort: 55 },
    note: 'Praga 1 / Malá Strana • Hotel + tabernas checas',
  },
  munich: {
    lodging: { budget: 44, mid: 96, comfort: 185 },
    food: { budget: 24, mid: 46, comfort: 80 },
    note: 'Marienplatz/Maxvorstadt • Hotel + biergarten',
  },
  zurich: {
    lodging: { budget: 62, mid: 132, comfort: 250 },
    food: { budget: 36, mid: 66, comfort: 120 },
    note: 'Suiza • Hospedaje y restaurantes de costo elevado',
  },
  berna: {
    lodging: { budget: 56, mid: 120, comfort: 225 },
    food: { budget: 34, mid: 60, comfort: 110 },
    note: 'Casco antiguo • Hotel + comidas',
  },
  toledo: {
    lodging: { budget: 28, mid: 58, comfort: 112 },
    food: { budget: 18, mid: 34, comfort: 58 },
    note: 'Casco histórico • Hotel + mesones castellanos',
  },
  segovia: {
    lodging: { budget: 28, mid: 56, comfort: 110 },
    food: { budget: 18, mid: 34, comfort: 58 },
    note: 'Acueducto/Centro • Hotel + asadores',
  },
  barcelona: {
    lodging: { budget: 45, mid: 96, comfort: 185 },
    food: { budget: 23, mid: 44, comfort: 80 },
    note: 'Eixample/Born • Hotel + tasa y comidas',
  },
  oporto: {
    lodging: { budget: 30, mid: 64, comfort: 125 },
    food: { budget: 18, mid: 34, comfort: 60 },
    note: 'Ribeira/Baixa • Hotel + gastronomía portuguesa',
  },
  braga: {
    lodging: { budget: 25, mid: 50, comfort: 95 },
    food: { budget: 15, mid: 28, comfort: 50 },
    note: 'Centro histórico • Estancia y comida accesible',
  },
  lovaina: {
    lodging: { budget: 35, mid: 74, comfort: 140 },
    food: { budget: 20, mid: 38, comfort: 65 },
    note: 'Ciudad universitaria • Hotel + brasseries',
  },
  lisboa: {
    lodging: { budget: 35, mid: 74, comfort: 145 },
    food: { budget: 19, mid: 36, comfort: 65 },
    note: 'Baixa/Chiado • Hotel + tascas y restaurantes',
  },
};

/** Tarifas por país y la de respaldo `default` (legacy `COUNTRY_NIGHTLY_FALLBACK_EUR`). */
export const COUNTRY_NIGHTLY_EUR: Readonly<Record<string, NightlyTable>> = {
  suiza: {
    lodging: { budget: 58, mid: 123, comfort: 235 },
    food: { budget: 34, mid: 62, comfort: 110 },
  },
  'paises bajos': {
    lodging: { budget: 52, mid: 108, comfort: 205 },
    food: { budget: 26, mid: 50, comfort: 85 },
  },
  belgica: {
    lodging: { budget: 39, mid: 83, comfort: 158 },
    food: { budget: 21, mid: 42, comfort: 72 },
  },
  alemania: {
    lodging: { budget: 39, mid: 84, comfort: 160 },
    food: { budget: 21, mid: 42, comfort: 75 },
  },
  espana: {
    lodging: { budget: 36, mid: 75, comfort: 145 },
    food: { budget: 19, mid: 37, comfort: 65 },
  },
  portugal: {
    lodging: { budget: 31, mid: 64, comfort: 125 },
    food: { budget: 17, mid: 34, comfort: 60 },
  },
  chequia: {
    lodging: { budget: 28, mid: 60, comfort: 115 },
    food: { budget: 16, mid: 30, comfort: 55 },
  },
  'republica checa': {
    lodging: { budget: 28, mid: 60, comfort: 115 },
    food: { budget: 16, mid: 30, comfort: 55 },
  },
  polonia: {
    lodging: { budget: 24, mid: 52, comfort: 102 },
    food: { budget: 14, mid: 26, comfort: 48 },
  },
  colombia: {
    lodging: { budget: 15, mid: 35, comfort: 72 },
    food: { budget: 11, mid: 20, comfort: 38 },
  },
  default: {
    lodging: { budget: 36, mid: 77, comfort: 148 },
    food: { budget: 19, mid: 38, comfort: 67 },
  },
};

/** Tramos conocidos `origen->destino|medio` en estilo «mid» (legacy `SPECIFIC_LEG_ESTIMATES_EUR`). */
export const SPECIFIC_LEGS_EUR: Readonly<
  Record<string, { readonly cost: number; readonly desc: string }>
> = {
  'medellin->madrid|plane': {
    cost: 640,
    desc: 'Vuelo transatlántico MDE → MAD (Air Europa / Avianca / Iberia)',
  },
  'madrid->bruselas|plane': {
    cost: 78,
    desc: 'Vuelo europeo MAD → BRU (Ryanair / Brussels Airlines / Iberia)',
  },
  'bruselas->amsterdam|train': {
    cost: 48,
    desc: 'Tren Eurostar / Intercity Direct Bruselas → Ámsterdam (~2h)',
  },
  'amsterdam->berlin|train': {
    cost: 65,
    desc: 'Tren directo ICE Deutsche Bahn Ámsterdam → Berlín (~6h)',
  },
  'berlin->varsovia|train': { cost: 49, desc: 'Tren EuroCity Berlín-Warszawa-Express (~5h 30m)' },
  'varsovia->cracovia|train': { cost: 32, desc: 'Tren alta velocidad PKP Pendolino EIP (~2h 20m)' },
  'cracovia->praga|train': {
    cost: 39,
    desc: 'Tren EuroCity / RegioJet Cracovia → Praga (~6h 30m)',
  },
  'praga->munich|car': {
    cost: 58,
    desc: 'Automóvil Praga → Múnich (380 km: combustible + viñeta por persona)',
  },
  'munich->zurich|plane': { cost: 118, desc: 'Vuelo corto MUC → ZRH (SWISS / Lufthansa ~1h)' },
  'zurich->berna|car': {
    cost: 28,
    desc: 'Automóvil Zúrich → Berna (125 km: gasolina + autopista suiza)',
  },
  'berna->madrid|plane': { cost: 112, desc: 'Vuelo Suiza (ZRH/GVA/BSL) → Madrid (~2h 20m)' },
  'madrid->toledo|car': {
    cost: 16,
    desc: 'Automóvil Madrid → Toledo (75 km: combustible / peaje)',
  },
  'toledo->segovia|car': {
    cost: 26,
    desc: 'Automóvil Toledo → Segovia (165 km: combustible + autopista AP-6)',
  },
  'segovia->barcelona|plane': {
    cost: 68,
    desc: 'Vuelo puente aéreo vía MAD → BCN (Vueling / Iberia / Low-cost)',
  },
  'barcelona->oporto|plane': { cost: 62, desc: 'Vuelo directo BCN → OPO (Ryanair / Vueling ~2h)' },
  'oporto->braga|car': {
    cost: 14,
    desc: 'Automóvil Oporto → Braga (55 km: autopista A3 + combustible)',
  },
  'braga->lovaina|plane': { cost: 88, desc: 'Vuelo OPO → BRU + traslado a Lovaina (25 min)' },
  'lovaina->lisboa|plane': {
    cost: 92,
    desc: 'Vuelo BRU → LIS (TAP Air Portugal / Ryanair / Brussels)',
  },
};
