import { Component } from '@angular/core';
// DR-16: 31 líneas de plantilla y 21 de estilos en línea (una más que el máximo en cada caso).
@Component({
  selector: 'tr-bad-dr16',
  template: `
    <p>Línea 1</p>
    <p>Línea 2</p>
    <p>Línea 3</p>
    <p>Línea 4</p>
    <p>Línea 5</p>
    <p>Línea 6</p>
    <p>Línea 7</p>
    <p>Línea 8</p>
    <p>Línea 9</p>
    <p>Línea 10</p>
    <p>Línea 11</p>
    <p>Línea 12</p>
    <p>Línea 13</p>
    <p>Línea 14</p>
    <p>Línea 15</p>
    <p>Línea 16</p>
    <p>Línea 17</p>
    <p>Línea 18</p>
    <p>Línea 19</p>
    <p>Línea 20</p>
    <p>Línea 21</p>
    <p>Línea 22</p>
    <p>Línea 23</p>
    <p>Línea 24</p>
    <p>Línea 25</p>
    <p>Línea 26</p>
    <p>Línea 27</p>
    <p>Línea 28</p>
    <p>Línea 29</p>
    <p>Línea 30</p>
    <p>Línea 31</p>
  `,
  styles: `
    :host {
      --l1: 1px;
      --l2: 2px;
      --l3: 3px;
      --l4: 4px;
      --l5: 5px;
      --l6: 6px;
      --l7: 7px;
      --l8: 8px;
      --l9: 9px;
      --l10: 10px;
      --l11: 11px;
      --l12: 12px;
      --l13: 13px;
      --l14: 14px;
      --l15: 15px;
      --l16: 16px;
      --l17: 17px;
      --l18: 18px;
      --l19: 19px;
    }
  `,
})
export class BadDr16Component {}
