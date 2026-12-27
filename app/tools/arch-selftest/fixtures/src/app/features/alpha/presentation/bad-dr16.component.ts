import { Component } from '@angular/core';
// DR-16: 31 líneas de plantilla y 21 de estilos en línea (una más que el máximo en cada caso).
@Component({
  selector: 'tr-bad-dr16',
  template: `
    <p>1</p>
    <p>2</p>
    <p>3</p>
    <p>4</p>
    <p>5</p>
    <p>6</p>
    <p>7</p>
    <p>8</p>
    <p>9</p>
    <p>10</p>
    <p>11</p>
    <p>12</p>
    <p>13</p>
    <p>14</p>
    <p>15</p>
    <p>16</p>
    <p>17</p>
    <p>18</p>
    <p>19</p>
    <p>20</p>
    <p>21</p>
    <p>22</p>
    <p>23</p>
    <p>24</p>
    <p>25</p>
    <p>26</p>
    <p>27</p>
    <p>28</p>
    <p>29</p>
    <p>30</p>
    <p>31</p>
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
