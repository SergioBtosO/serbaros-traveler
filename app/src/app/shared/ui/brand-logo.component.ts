import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

export type BrandLogoVariant = 'compact' | 'full' | 'mark' | 'mark-small';

const VIEW_BOXES: Record<BrandLogoVariant, string> = {
  full: '-4 2.17 427.2 98.95',
  compact: '-4 2.17 341.77 95.83',
  mark: '0 3 76 62',
  'mark-small': '0 3 76 62',
};

/**
 * Logo de Traveler by Serbaros (manual de marca §2, §4 y §9; decisión D-29).
 *
 * - **Procedencia:** los trazados son los del paquete de marca (`docs/brand/assets/logo/svg/` y
 *   `simbolo/svg/`), con los colores cambiados por las variables de tema `--tr-*`. Así un solo SVG sirve
 *   para claro y oscuro. No se edita a mano: se regenera desde el paquete.
 * - **Texto en trazos:** «raveler» y «by Serbaros» no se reescriben con una fuente (manual §3).
 * - **Variantes y mínimos en pantalla:**
 *   - `full`: T + «raveler» + «by Serbaros», desde 36 px de alto (D-29). Pies, menú lateral y portada.
 *   - `compact`: T + «raveler», desde 28 px de alto.
 *   - `mark`: símbolo T detallado, desde 48 px.
 *   - `mark-small`: símbolo T simplificado, entre 16 y 48 px. Menú lateral replegado y cabecera móvil.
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
  protected readonly hasWordmark = computed(() => {
    const v = this.variant();
    return v === 'compact' || v === 'full';
  });
  protected readonly markTransform = computed(() => (this.hasWordmark() ? 'scale(1.46875)' : null));
  protected readonly ariaLabel = computed(() =>
    this.hasWordmark() ? 'Traveler by Serbaros' : 'Traveler',
  );
  protected readonly svgClasses = computed(() => {
    const extra = this.svgClass().trim();
    return extra ? `block w-auto ${extra}` : 'block w-auto';
  });
}
