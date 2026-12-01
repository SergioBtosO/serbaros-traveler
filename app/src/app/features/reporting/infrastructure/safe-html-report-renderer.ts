import { Injectable } from '@angular/core';
import { TripReportRenderer } from '../application/report-ports';
import {
  amount,
  countriesPercent,
  documentTitle,
  itineraryFooterLabel,
  longDate,
  reportKpis,
  STATUS_TEXT,
  subtitle,
  tariffsNote,
  transportText,
} from '../application/report-text';
import type {
  RenderedReport,
  ReportFinanceSection,
  ReportFormat,
  ReportPlanSection,
  ReportRoute,
  ReportTripHeader,
  TripReportModel,
} from '../application/trip-report-model';
import { css, html, imageDataUrl, safeColor, toHtmlString, type SafeHtml } from './safe-html';

/** BOM UTF-8: Word abre el .doc HTML con la codificación correcta (legacy L12177). */
const BOM = String.fromCharCode(0xfeff);

/** Estilos del documento (legacy L12001-12031), con las fuentes del sistema: el archivo va suelto. */
const STYLES = css`
  @page {
    size: A4;
    margin: 14mm;
  }
  body {
    font-family: 'Segoe UI', Arial, sans-serif;
    color: #0f172a;
    margin: 0;
    padding: 24px;
    background: #ffffff;
    line-height: 1.45;
  }
  .container {
    max-width: 960px;
    margin: 0 auto;
  }
  .header {
    border-bottom: 3px solid #a97a2b;
    padding-bottom: 14px;
    margin-bottom: 20px;
  }
  .brand {
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 1px;
    text-transform: uppercase;
    color: #a97a2b;
  }
  .trip-title {
    font-size: 20px;
    font-weight: 800;
    color: #16233f;
    margin: 8px 0 0 0;
  }
  .subtitle {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    color: #64748b;
    margin-top: 3px;
    font-weight: 700;
  }
  .meta {
    font-size: 12px;
    color: #475569;
    margin-top: 6px;
  }
  .cover {
    margin-bottom: 16px;
  }
  .cover img {
    width: 100%;
    max-height: 180px;
    object-fit: cover;
    display: block;
    border-radius: 12px;
  }
  .kpi-table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 8px 0;
    margin: 0 -8px 20px -8px;
  }
  .kpi-card {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 10px 12px;
    width: 25%;
    vertical-align: top;
  }
  .kpi-card.total {
    background: #ecfdf5;
    border-color: #6ee7b7;
  }
  .kpi-label {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: #64748b;
    font-weight: 700;
  }
  .kpi-value {
    font-size: 18px;
    font-weight: 800;
    color: #0f172a;
    margin-top: 4px;
  }
  .kpi-card.total .kpi-value {
    color: #047857;
  }
  .kpi-sub {
    font-size: 11px;
    color: #64748b;
    margin-top: 2px;
  }
  h2 {
    font-size: 15px;
    text-transform: uppercase;
    letter-spacing: 0.7px;
    color: #0f766e;
    border-left: 4px solid #a97a2b;
    padding-left: 10px;
    margin: 22px 0 10px 0;
    page-break-after: avoid;
    break-after: avoid;
  }
  .map-box {
    background: #020617;
    border-radius: 12px;
    padding: 8px;
    text-align: center;
    border: 1px solid #1e293b;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .map-box img {
    max-width: 100%;
    height: auto;
    border-radius: 8px;
    display: block;
    margin: 0 auto;
  }
  table.data-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
    font-size: 12px;
  }
  table.data-table thead {
    display: table-header-group;
  }
  table.data-table tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }
  table.data-table th {
    background: #16233f;
    color: #ffffff;
    padding: 8px 10px;
    text-align: left;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }
  table.data-table td {
    border-bottom: 1px solid #e2e8f0;
    padding: 8px 10px;
    vertical-align: middle;
  }
  table.data-table tr:nth-child(even) td {
    background: #f8fafc;
  }
  table.data-table tfoot td {
    background: #ecfdf5;
    font-weight: 800;
    border-top: 2px solid #10b981;
    font-size: 13px;
    color: #065f46;
  }
  .num {
    text-align: right;
    white-space: nowrap;
  }
  .center {
    text-align: center;
  }
  .rate {
    font-size: 10px;
    color: #64748b;
  }
  .muted {
    color: #64748b;
    font-size: 12px;
  }
  .chip {
    display: inline-block;
    margin: 3px 4px;
    padding: 4px 10px;
    border-radius: 999px;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    font-size: 12px;
    color: #0f172a;
  }
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-right: 6px;
  }
  .footer {
    margin-top: 28px;
    padding-top: 12px;
    border-top: 1px solid #e2e8f0;
    font-size: 11px;
    color: #64748b;
  }
`;

function headerHtml(model: TripReportModel): SafeHtml {
  const h = model.header;
  const plan = model.plan;
  return html`<div class="header">
    <div class="brand">Traveler by Serbaros</div>
    <h1 class="trip-title">${h.title}</h1>
    <div class="subtitle">${subtitle(h)}</div>
    <div class="meta">
      <strong>Fecha:</strong> ${longDate(model.generatedOn)}
      ${plan ? html` • <strong>Estilo:</strong> ${plan.budgetTier}` : null} •
      <strong>Moneda:</strong> ${plan?.currency ?? h.baseCurrency}
    </div>
  </div>`;
}

function kpisHtml(model: TripReportModel): SafeHtml | null {
  const kpis = reportKpis(model);
  if (kpis.length === 0) return null;
  return html`<table class="kpi-table">
    <tr>
      ${kpis.map(
        (k) =>
          html`<td class="kpi-card${k.highlight ? ' total' : ''}">
            <div class="kpi-label">${k.label}</div>
            <div class="kpi-value">${k.value}</div>
            <div class="kpi-sub">${k.detail}</div>
          </td>`,
      )}
    </tr>
  </table>`;
}

function itineraryHtml(route: ReportRoute | null): SafeHtml {
  if (!route) {
    return html`<h2>Itinerario y presupuesto desglosado por persona</h2>
      <p class="muted">No hay paradas registradas en el itinerario.</p>`;
  }
  const rows = route.stops.map(
    (s, i) =>
      html`<tr>
        <td class="center"><strong>${i + 1}</strong></td>
        <td>
          <strong>${s.name}</strong>
          <div class="rate">${s.country}</div>
        </td>
        <td>${transportText(s.transport)}</td>
        <td class="center">${s.nights}</td>
        <td class="num">
          ${amount(s.lodging)}
          ${s.lodgingPerNight ? html`<div class="rate">(${amount(s.lodgingPerNight)}/n)</div>` : null}
        </td>
        <td class="num">
          ${amount(s.food)}
          ${s.foodPerDay ? html`<div class="rate">(${amount(s.foodPerDay)}/d)</div>` : null}
        </td>
        <td class="num"><strong>${amount(s.subtotal)}</strong></td>
      </tr>`,
  );
  return html`<h2>Itinerario y presupuesto desglosado por persona · ${route.routeName}</h2>
    <table class="data-table">
      <thead>
        <tr>
          <th class="center">#</th>
          <th>Ciudad / País</th>
          <th>Transporte desde parada anterior</th>
          <th class="center">Noches</th>
          <th class="num">Hospedaje</th>
          <th class="num">Comida</th>
          <th class="num">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="3">${itineraryFooterLabel(route.connectedLegs, route.transportTotal)}</td>
          <td class="center">${route.nights}</td>
          <td class="num">${amount(route.lodgingTotal)}</td>
          <td class="num">${amount(route.foodTotal)}</td>
          <td class="num">${amount(route.totalPerPerson)}</td>
        </tr>
      </tfoot>
    </table>`;
}

function membersHtml(header: ReportTripHeader): SafeHtml | null {
  if (header.members.length === 0) return null;
  return html`<h2>Viajeros del viaje (${header.members.length})</h2>
    <div>
      ${header.members.map(
        (m) =>
          html`<span class="chip"
            ><strong>${m.name}</strong> · ${m.role} · ${STATUS_TEXT[m.status]}</span
          >`,
      )}
    </div>`;
}

function countriesHtml(plan: ReportPlanSection | null): SafeHtml {
  const countries = plan?.paintedCountries ?? [];
  return html`<h2>Países pintados (${countries.length})</h2>
    <div>
      ${
        countries.length > 0
          ? countries.map(
              (c) =>
                html`<span class="chip"
                  ><span class="dot" style="background:${safeColor(c.color)}"></span>${c.name} ·
                  ${c.category}</span
                >`,
            )
          : html`<p class="muted">No hay países pintados seleccionados.</p>`
      }
    </div>`;
}

function financeHtml(finance: ReportFinanceSection | null): SafeHtml | null {
  if (!finance) return null;
  return html`<h2>Finanzas del viaje (en EUR)</h2>
    <p>
      Gasto real: <strong>${amount(finance.actualSpent)}</strong> • Pendiente de liquidar:
      <strong>${amount(finance.pendingToSettle)}</strong> • Pagos registrados: ${finance.payments}
    </p>`;
}

/**
 * Adaptador de `TripReportRenderer` (ADR-016, D-49, INF-1 e INF-3): Word como .doc HTML con BOM
 * (`application/msword`, paridad) y HTML. Todo el texto pasa por `html`, que escapa; los colores se
 * validan y las imágenes son `data:image` de PNG, JPEG o WebP generadas por la app.
 */
@Injectable()
export class SafeHtmlReportRenderer extends TripReportRenderer {
  async render(model: TripReportModel, format: ReportFormat): Promise<RenderedReport> {
    const [cover, map] = await Promise.all([
      imageDataUrl(model.cover).catch(() => null),
      imageDataUrl(model.mapImage).catch(() => null),
    ]);
    const plan = model.plan;
    const painted = plan?.paintedCountries.length ?? 0;
    const doc = html`<!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8" />
          <title>${documentTitle(model)}</title>
          <style>
            ${STYLES}
          </style>
        </head>
        <body>
          <div class="container">
            ${headerHtml(model)}
            ${cover ? html`<div class="cover"><img src="${cover}" alt="Portada del viaje" /></div>` : null}
            ${kpisHtml(model)}
            ${
              map
                ? html`<h2>Mapa de países y ruta trazada</h2>
                    <div class="map-box">
                      <img
                        src="${map}"
                        alt="Mapa del viaje: ${painted} países (${countriesPercent(painted, plan?.totalCountries ?? 0)} %)"
                      />
                    </div>`
                : null
            }
            ${itineraryHtml(plan?.route ?? null)} ${membersHtml(model.header)}
            ${countriesHtml(plan)} ${financeHtml(model.finance)}
            <div class="footer">
              Generado con <strong>Traveler by Serbaros</strong> · Serbaros Developing Technology ·
              ${tariffsNote(model)}
            </div>
          </div>
        </body>
      </html>`;
    const text = toHtmlString(doc);
    return format === 'doc'
      ? { mimeType: 'application/msword;charset=utf-8', content: BOM + text }
      : { mimeType: 'text/html;charset=utf-8', content: text };
  }
}
