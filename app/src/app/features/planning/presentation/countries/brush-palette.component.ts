import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideChevronDown, lucidePalette } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardDropdownImports } from '@/shared/components/dropdown';
import { CATEGORY_COLORS, isHexColor, type PaintStyle } from '../../domain/painted-country';
import { BRUSH_PRESETS, CATEGORY_LABELS } from '../country-categories';

/**
 * Pincel compacto para pintar países: botón desplegable con las cuatro categorías y un color
 * personalizado. El pincel elegido se usa al tocar un país en el mapa o en la lista.
 */
@Component({
  selector: 'tr-brush-palette',
  imports: [NgIcon, ZardButtonComponent, ...ZardDropdownImports],
  viewProviders: [provideIcons({ lucidePalette, lucideChevronDown, lucideCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './brush-palette.component.html',
})
export class BrushPaletteComponent {
  readonly brush = input.required<PaintStyle>();
  readonly brushChange = output<PaintStyle>();

  protected readonly presets = BRUSH_PRESETS;
  protected readonly customLabel = CATEGORY_LABELS.custom;
  protected readonly isCustom = computed(() => this.brush().category === 'custom');
  protected readonly activeLabel = computed(() => CATEGORY_LABELS[this.brush().category]);
  /** Color del selector personalizado: el del pincel si es personalizado, o el de la categoría. */
  protected readonly customColor = computed(() =>
    this.isCustom() ? this.brush().color : CATEGORY_COLORS.custom,
  );

  protected select(brush: PaintStyle): void {
    this.brushChange.emit({ category: brush.category, color: brush.color });
  }

  protected selectCustom(color: string): void {
    if (isHexColor(color)) this.brushChange.emit({ category: 'custom', color });
  }

  protected isSelected(preset: PaintStyle): boolean {
    const brush = this.brush();
    return brush.category === preset.category && brush.color === preset.color;
  }
}
