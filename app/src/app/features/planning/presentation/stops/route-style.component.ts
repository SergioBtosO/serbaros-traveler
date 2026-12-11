import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSlidersHorizontal } from '@ng-icons/lucide';
import { ZardButtonComponent } from '@/shared/components/button';
import {
  CURVE_STYLES,
  DASH_STYLES,
  ROUTE_COLOR_MODES,
  type RouteStyle,
} from '../../domain/plan-settings';
import { isHexColor } from '../../domain/painted-country';
import { PlannerStore } from '../planner.store';

/** Nombres de las opciones (legacy `#route-settings-panel`, l. 2705–2760). */
const CURVE_LABELS: Readonly<Record<RouteStyle['curveStyle'], string>> = {
  arc: 'Arco aéreo (ida y vuelta)',
  geodesic: 'Geodésica esférica',
  straight: 'Línea recta',
};
const DASH_LABELS: Readonly<Record<RouteStyle['dashStyle'], string>> = {
  animated: 'Flujo animado',
  dashed: 'Guiones fijos',
  dotted: 'Punteada fina',
  solid: 'Sólida continua',
};
const COLOR_MODE_LABELS: Readonly<Record<RouteStyle['colorMode'], string>> = {
  custom: 'Color único',
  transport: 'Según transporte',
  target: 'Según color de parada',
};

/**
 * «Ver ruta» y «Ajustar línea» (TV1-028, legacy l. 2690–2770): cómo se dibujan las líneas de la ruta.
 * Van sobre el mapa de la pestaña «Mapa», no en la lista de paradas. Los deslizadores previsualizan al
 * arrastrar y guardan al soltar.
 */
@Component({
  selector: 'tr-route-style',
  imports: [NgIcon, ZardButtonComponent],
  viewProviders: [provideIcons({ lucideSlidersHorizontal })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './route-style.component.html',
})
export class RouteStyleComponent {
  protected readonly store = inject(PlannerStore);
  protected readonly open = signal(false);
  protected readonly curves = CURVE_STYLES.map((value) => ({ value, label: CURVE_LABELS[value] }));
  protected readonly dashes = DASH_STYLES.map((value) => ({ value, label: DASH_LABELS[value] }));
  protected readonly colorModes = ROUTE_COLOR_MODES.map((value) => ({
    value,
    label: COLOR_MODE_LABELS[value],
  }));

  protected set(patch: Partial<RouteStyle>, commit = true): void {
    void this.store.updateRouteStyle(patch, commit);
  }

  protected setNumber(
    key: 'width' | 'curvature' | 'opacity',
    value: string,
    commit: boolean,
  ): void {
    const number = Number(value);
    if (Number.isFinite(number)) this.set({ [key]: number }, commit);
  }

  protected setColor(value: string): void {
    if (isHexColor(value)) this.set({ color: value });
  }
}
