import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrandLogoComponent, type BrandLogoVariant } from './brand-logo.component';

@Component({
  imports: [BrandLogoComponent],
  template: `
    <tr-brand-logo
      [variant]="variant"
      [height]="height"
      [svgClass]="svgClass"
      [decorative]="decorative"
    />
  `,
})
class HostComponent {
  variant: BrandLogoVariant = 'compact';
  height: number | null = 28;
  svgClass = '';
  decorative = false;
}

describe('BrandLogoComponent', () => {
  const render = (props: Partial<HostComponent> = {}) => {
    const fixture = TestBed.createComponent(HostComponent);
    Object.assign(fixture.componentInstance, props);
    fixture.detectChanges();
    const svg = fixture.nativeElement.querySelector('svg') as SVGElement;
    return { fixture, svg };
  };

  it('compact muestra el símbolo y el wordmark Traveler', () => {
    const { svg } = render({ variant: 'compact', height: 46 });
    expect(svg.getAttribute('viewBox')).toBe('31 30 821 318');
    expect(svg.getAttribute('height')).toBe('46');
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Traveler by Serbaros');
    expect(svg.querySelector('[data-part="maleta"].f-ink')).not.toBeNull();
    expect(svg.querySelector('[data-part="raveler"].f-ink')).not.toBeNull();
    expect(svg.querySelector('[data-part="ruta"].f-route')).not.toBeNull();
    expect(svg.querySelector('[data-part="pin"].f-pin')).not.toBeNull();
    expect(svg.querySelector('.f-muted')).toBeNull();
  });

  it('full incluye la firma by Serbaros con --tr-logo-muted', () => {
    const { svg } = render({ variant: 'full', height: 52 });
    expect(svg.getAttribute('viewBox')).toBe('31 30 821 318');
    expect(svg.getAttribute('height')).toBe('52');
    expect(svg.querySelector('[data-part="endoso"].f-muted')).not.toBeNull();
  });

  it('mark y mark-small renderizan solo el icono, sin texto', () => {
    for (const variant of ['mark', 'mark-small'] as const) {
      const svg = render({ variant, height: 48 }).svg;
      expect(svg.getAttribute('viewBox')).toBe('64 104 711 631');
      expect(svg.getAttribute('aria-label')).toBe('Traveler');
      expect(svg.querySelector('[data-part="maleta"]')).not.toBeNull();
      expect(svg.querySelector('[data-part="raveler"]')).toBeNull();
      expect(svg.querySelector('.f-muted')).toBeNull();
    }
  });

  it('aplica la sombra al dibujo y a «raveler», pero no a «by Serbaros»', () => {
    const { svg } = render({ variant: 'full', height: 112 });
    const filterId = svg.querySelector('filter')?.getAttribute('id');
    expect(filterId).toMatch(/^tr-logo-sombra-\d+$/);
    const shadowed = svg.querySelector(`g[filter="url(#${filterId})"]`);
    expect(shadowed?.querySelector('[data-part="raveler"]')).not.toBeNull();
    expect(shadowed?.querySelector('[data-part="endoso"]')).toBeNull();
    expect(svg.querySelector('[data-part="endoso"]')).not.toBeNull();
  });

  it('omite el atributo height cuando es null y añade clases responsivas', () => {
    const { svg } = render({
      variant: 'full',
      height: null,
      svgClass: 'h-[52px] lg:h-[60px]',
      decorative: true,
    });
    expect(svg.getAttribute('height')).toBeNull();
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('role')).toBeNull();
    expect(svg.classList.contains('h-[52px]')).toBe(true);
    expect(svg.classList.contains('lg:h-[60px]')).toBe(true);
  });
});
