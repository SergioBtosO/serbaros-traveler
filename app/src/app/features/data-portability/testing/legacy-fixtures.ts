/**
 * Fixtures legacy sintéticos (TV1-003, sin PII): `docs/testing/fixtures/legacy/`.
 * Se importan como JSON y se reserializan cuando un test necesita el valor crudo de una clave.
 */
import exportUnViajeV3 from '../../../../../../docs/testing/fixtures/legacy/export-un-viaje-v3.json';
import exportUnificado from '../../../../../../docs/testing/fixtures/legacy/export-unificado.json';
import multitripV4 from '../../../../../../docs/testing/fixtures/legacy/localstorage-multitrip-v4.json';
import profileV1 from '../../../../../../docs/testing/fixtures/legacy/localstorage-profile-v1.json';
import savedMapV2 from '../../../../../../docs/testing/fixtures/legacy/localstorage-saved-map-v2.json';
import savedMapV3 from '../../../../../../docs/testing/fixtures/legacy/localstorage-saved-map-v3.json';
import themeV1 from '../../../../../../docs/testing/fixtures/legacy/localstorage-theme-v1.json';
import fechasSinRegreso from '../../../../../../docs/testing/fixtures/legacy/edge-cases/fechas-sin-regreso.json';
import integranteHuerfano from '../../../../../../docs/testing/fixtures/legacy/edge-cases/integrante-huerfano-pagador.json';
import monedaCop from '../../../../../../docs/testing/fixtures/legacy/edge-cases/moneda-cop.json';
import portadaPlaceholder from '../../../../../../docs/testing/fixtures/legacy/edge-cases/portada-placeholder.json';
import viajeSinRutas from '../../../../../../docs/testing/fixtures/legacy/edge-cases/viaje-sin-rutas.json';
import formatoV30 from '../../../../../../docs/testing/fixtures/legacy/edge-cases/formato-v30-origenes.json';

export const FIXTURES = {
  exportUnViajeV3,
  exportUnificado,
  multitripV4,
  profileV1,
  savedMapV2,
  savedMapV3,
  themeV1,
} as const;

/** Casos límite: todos son valores de `serbaros_tracker_multitrip_v4`. */
export const EDGE_CASES = {
  fechasSinRegreso,
  integranteHuerfano,
  monedaCop,
  portadaPlaceholder,
  viajeSinRutas,
  formatoV30,
} as const;

export const raw = (value: unknown): string => JSON.stringify(value);

export const NOW = '2026-11-26T10:00:00.000Z';
