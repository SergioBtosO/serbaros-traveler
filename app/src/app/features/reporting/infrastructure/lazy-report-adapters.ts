import { Injectable } from '@angular/core';
import { MapImageRenderer, TripReportRenderer } from '../application/report-ports';
import type {
  RenderedReport,
  ReportFormat,
  ReportMap,
  TripReportModel,
} from '../application/trip-report-model';

/**
 * Los exportadores van en chunks diferidos (ADR-023): reporting se registra en el inyector del shell,
 * así que estos proxies solo hacen `import()` del adaptador real la primera vez que se exporta. Así D3,
 * TopoJSON y el builder del documento no entran en el chunk del shell.
 */

@Injectable()
export class LazyMapImageRenderer extends MapImageRenderer {
  private renderer: Promise<MapImageRenderer> | null = null;

  async renderPng(map: ReportMap): Promise<Blob | null> {
    this.renderer ??= import('./map-image/d3-map-image-renderer').then(
      (m) => new m.D3MapImageRenderer(),
    );
    return (await this.renderer).renderPng(map);
  }

  override async renderSvg(map: ReportMap): Promise<string | null> {
    this.renderer ??= import('./map-image/d3-map-image-renderer').then(
      (m) => new m.D3MapImageRenderer(),
    );
    return (await this.renderer).renderSvg?.(map) ?? null;
  }
}

@Injectable()
export class LazyTripReportRenderer extends TripReportRenderer {
  private renderer: Promise<TripReportRenderer> | null = null;

  async render(model: TripReportModel, format: ReportFormat): Promise<RenderedReport> {
    this.renderer ??= import('./safe-html-report-renderer').then(
      (m) => new m.SafeHtmlReportRenderer(),
    );
    return (await this.renderer).render(model, format);
  }
}
