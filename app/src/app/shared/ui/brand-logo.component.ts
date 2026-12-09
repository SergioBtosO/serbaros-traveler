import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

export type BrandLogoVariant = 'compact' | 'full' | 'mark' | 'mark-small';

/** Cajas ajustadas al dibujo del kit 2027 v3, con 4 unidades de aire (logo: 882 × 378; icono: 839 × 839). */
let nextShadowId = 0;

/**
 * Sombra en unidades del viewBox, pensada para verse a 48–112 px de alto (el icono está dibujado al doble de escala).
 * Color y opacidad por tema en --tr-logo-shadow y --tr-logo-shadow-opacity.
 */
const SHADOWS: Record<BrandLogoVariant, { dy: number; blur: number }> = {
  full: { dy: 7, blur: 8 },
  compact: { dy: 7, blur: 8 },
  mark: { dy: 14, blur: 16 },
  'mark-small': { dy: 14, blur: 16 },
};

const VIEW_BOXES: Record<BrandLogoVariant, string> = {
  full: '31 30 821 318',
  compact: '31 30 821 318',
  mark: '64 104 711 631',
  'mark-small': '64 104 711 631',
};

/**
 * Logo de Traveler by Serbaros (manual de marca §14, kit 2027 v3).
 *
 * - **Procedencia:** los trazados son los del kit 2027 v3 (`01_svg/color/traveler-logo-*` e
 *   `traveler-icono-*`), con los colores cambiados por las variables `--tr-logo-*`. Así un solo SVG sirve
 *   para claro y oscuro. No se edita a mano: se regenera desde el kit.
 * - **Texto en trazos:** «raveler» y «by Serbaros» no se reescriben con una fuente (manual §3).
 * - **Variantes y mínimos en pantalla (kit 2027, manual §14):**
 *   - `full`: icono + «raveler» + «by Serbaros», desde 96 px de alto; por debajo «by Serbaros» no se lee.
 *   - `compact`: icono + «raveler», desde 40 px de alto. Cabeceras y pies.
 *   - `mark`: solo el icono, desde 48 px.
 *   - `mark-small`: el mismo icono, entre 16 y 48 px (el kit 2027 no tiene versión simplificada).
 * - **Sombra:** suave en el dibujo y «raveler» (manual §14); «by Serbaros» va sin sombra.
 * - **Escalado:** por la altura (`height`, o `svgClass` si cambia con el ancho), nunca deformado.
 * - **Accesibilidad:** con `decorative`, el nombre lo da el enlace que lo contiene.
 */
@Component({
  selector: 'tr-brand-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0' },
  styleUrl: './brand-logo.component.css',
  templateUrl: './brand-logo.component.html',
})
export class BrandLogoComponent {
  readonly variant = input<BrandLogoVariant>('compact');
  readonly height = input<number | null>(28);
  readonly svgClass = input('');
  readonly decorative = input(false, { transform: booleanAttribute });

  protected readonly viewBox = computed(() => VIEW_BOXES[this.variant()]);
  protected readonly shadow = computed(() => SHADOWS[this.variant()]);
  protected readonly shadowId = `tr-logo-sombra-${++nextShadowId}`;
  protected readonly shadowUrl = `url(#${this.shadowId})`;
  protected readonly hasWordmark = computed(() => {
    const v = this.variant();
    return v === 'compact' || v === 'full';
  });
  protected readonly ariaLabel = computed(() =>
    this.hasWordmark() ? 'Traveler by Serbaros' : 'Traveler',
  );
  protected readonly svgClasses = computed(() => {
    const extra = this.svgClass().trim();
    return extra ? `block w-auto ${extra}` : 'block w-auto';
  });
}
