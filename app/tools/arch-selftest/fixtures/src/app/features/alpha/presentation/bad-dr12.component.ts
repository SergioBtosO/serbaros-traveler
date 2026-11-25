import { Component } from '@angular/core';
@Component({
  selector: 'tr-bad',
  template: `<div [innerHtml]="h"></div>
    <div [innerHTML]="h"></div>
    <div [outerHtml]="h"></div>
    <iframe [srcdoc]="h" title="a"></iframe><iframe srcdoc="x" title="b"></iframe>
    <div [innerText]="h"></div>`,
})
export class BadComponent {
  h = '';
  run(el: HTMLElement): void {
    el['innerHTML'] = this.h;
    el.innerHTML = this.h;
    el.textContent = this.h;
  }
}
