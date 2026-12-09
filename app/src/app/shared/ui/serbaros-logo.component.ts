import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';

let nextId = 0;

/**
 * Logo horizontal de Serbaros 2.0.0 para los pies de página (manual de marca §14).
 *
 * - **Procedencia:** isotipo PNG oficial de `_marca/Logos/SERBAROS/2.0.0/Propuesta/Assets_transparentes`
 *   (`public/brand/`) y wordmark «SERBAROS · DEVELOPING TECHNOLOGY» en Mohave convertido en trazos, con las
 *   medidas y colores de `Tema_3_Light_E6E8EB/logo-horizontal.png`. Sin eslogan: no se lee a tamaño de pie.
 * - **Temas:** wordmark #0A1437 en claro y blanco en oscuro; cada tema usa su isotipo.
 * - **Escalado:** por la altura, nunca deformado. Mínimo recomendado: 32 px de alto.
 */
@Component({
  selector: 'tr-serbaros-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0' },
  styleUrl: './serbaros-logo.component.css',
  templateUrl: './serbaros-logo.component.html',
})
export class SerbarosLogoComponent {
  readonly height = input<number>(40);
  readonly decorative = input(false, { transform: booleanAttribute });

  protected readonly lineId = `tr-serbaros-linea-${++nextId}`;
  protected readonly lineUrl = `url(#${this.lineId})`;
}
