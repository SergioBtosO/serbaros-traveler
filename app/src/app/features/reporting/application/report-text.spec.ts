import type { LocalDate } from '@/shared/kernel/domain/time';
import { eur, sampleReport, SAMPLE_PLAN } from '../testing/report-fixtures';
import {
  countriesPercent,
  longDate,
  reportKpis,
  shortDate,
  subtitle,
  tariffsNote,
  transportText,
} from './report-text';

const NBSP = ' ';

describe('Textos del informe (TV1-037)', () => {
  it('fechas en español sin pasar por la zona horaria', () => {
    expect(longDate('2026-11-30' as LocalDate)).toBe('30 de noviembre de 2026');
    expect(shortDate('2027-01-05' as LocalDate)).toBe('5 ene 2027');
  });

  it('subtítulo con fechas e integrantes, o «Fechas por definir»', () => {
    const header = sampleReport().header;
    expect(subtitle(header)).toBe('1 abr 2027 – 5 abr 2027 • 2–4 integrantes');
    expect(subtitle({ ...header, startDate: null, membersMin: 3, membersMax: 3 })).toBe(
      'Fechas por definir • 3 integrantes',
    );
  });

  it('transporte: inicio, tramo cortado o medio con km e importe en formato D-50', () => {
    expect(transportText({ kind: 'start' })).toBe('Inicio de ruta');
    expect(transportText({ kind: 'disconnected' })).toBe('Tramo independiente');
    expect(transportText({ kind: 'leg', mode: 'Avión', km: 503, perPerson: eur(1202) })).toBe(
      `Avión (503 km) — 1.202,00${NBSP}€`,
    );
  });

  it('cuatro KPIs con el total por persona destacado', () => {
    const kpis = reportKpis(sampleReport());
    expect(kpis.map((k) => k.label)).toEqual([
      'Países y ruta',
      'Hospedaje (4 noches)',
      'Comida y transporte',
      'Total estimado / persona',
    ]);
    expect(kpis[0]!.value).toBe('2 países (1 %)');
    expect(kpis[0]!.detail).toBe('2 paradas • 1250 km');
    expect(kpis[2]!.value).toBe(`1.352,00${NBSP}€`);
    expect(kpis[3]).toMatchObject({ value: `1.752,00${NBSP}€`, highlight: true });
  });

  it('sin plan no hay KPIs; sin ruta, solo el de países', () => {
    expect(reportKpis(sampleReport({ plan: null }))).toEqual([]);
    expect(reportKpis(sampleReport({ plan: { ...SAMPLE_PLAN, route: null } }))).toHaveLength(1);
  });

  it('nota de tarifas con la moneda y el estilo, o la moneda base sin plan', () => {
    expect(tariffsNote(sampleReport())).toBe('Tarifas estimadas por persona en EUR (Estándar)');
    expect(tariffsNote(sampleReport({ plan: null }))).toBe('Moneda del viaje: EUR');
  });

  it('porcentaje redondeado y 0 sin atlas', () => {
    expect(countriesPercent(9, 177)).toBe(5);
    expect(countriesPercent(1, 0)).toBe(0);
  });
});
