import { Injectable } from '@angular/core';
import {
  MapImageRenderer,
  ReportRouteReader,
  ReportTripReader,
  TripReportRenderer,
} from '../../application/report-ports';
import type {
  ReportDocument,
  ReportRoute,
  ReportTripHeader,
} from '../../application/trip-report-model';

/**
 * Stubs del arranque de S06 para los informes (TV1-037): sin viaje, sin ruta, sin mapa. La fase 2
 * (sesión reporting) los sustituye por los ACL y renderizadores reales y borra esta carpeta.
 */

@Injectable()
export class NullReportTripReader extends ReportTripReader {
  read(): Promise<ReportTripHeader | null> {
    return Promise.resolve(null);
  }
}

@Injectable()
export class NullReportRouteReader extends ReportRouteReader {
  read(): Promise<ReportRoute | null> {
    return Promise.resolve(null);
  }
}

@Injectable()
export class NullMapImageRenderer extends MapImageRenderer {
  renderPng(): Promise<Blob | null> {
    return Promise.resolve(null);
  }
}

/** No genera documentos: rechaza para que la UI no ofrezca una descarga vacía. */
@Injectable()
export class NullTripReportRenderer extends TripReportRenderer {
  render(): Promise<ReportDocument> {
    return Promise.reject(new Error('Los informes llegan en la fase 2 de S06 (TV1-037)'));
  }
}
