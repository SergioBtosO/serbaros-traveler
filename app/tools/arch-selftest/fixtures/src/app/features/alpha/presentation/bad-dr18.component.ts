import { Component } from '@angular/core';

/** Textos escritos fuera de un diccionario: tres en la plantilla y dos en el código, y un formato fijo. */
@Component({
  selector: 'tr-bad-dr18',
  template: `
    <h1 class="text-lg">Mis viajes</h1>
    <button type="button" aria-label="Cerrar">{{ open ? 'Abrir' : 'x' }}</button>
    <span>Traveler</span>
  `,
})
export class BadDr18Component {
  protected readonly open = true;
  protected readonly tab = { label: 'Agenda', path: 'agenda' };
  protected readonly notice = 'No se pudo guardar.';
  protected readonly km = new Intl.NumberFormat('es-ES').format(1200);
}
