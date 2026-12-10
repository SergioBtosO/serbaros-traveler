import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SerbarosLogoComponent } from './serbaros-logo.component';

@Component({
  imports: [SerbarosLogoComponent],
  template: `<tr-serbaros-logo [height]="height" [decorative]="decorative" />`,
})
class HostComponent {
  height = 40;
  decorative = false;
}

describe('SerbarosLogoComponent', () => {
  const render = (props: Partial<HostComponent> = {}) => {
    const fixture = TestBed.createComponent(HostComponent);
    Object.assign(fixture.componentInstance, props);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('svg') as SVGElement;
  };

  it('pinta el isotipo de cada tema y el wordmark en trazos', () => {
    const svg = render();
    expect(svg.getAttribute('height')).toBe('40');
    expect(svg.getAttribute('aria-label')).toBe('Serbaros Developing Technology');
    expect(svg.querySelector('image.sb-claro')?.getAttribute('href')).toBe(
      'brand/serbaros-isotipo-claro.png',
    );
    expect(svg.querySelector('image.sb-oscuro')?.getAttribute('href')).toBe(
      'brand/serbaros-isotipo-oscuro.png',
    );
    expect(svg.querySelector('path.sb-wordmark')?.getAttribute('d')?.length).toBeGreaterThan(100);
    expect(svg.querySelector('text')).toBeNull();
  });

  it('decorativo: oculto para lectores de pantalla', () => {
    const svg = render({ decorative: true });
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('role')).toBeNull();
  });
});
