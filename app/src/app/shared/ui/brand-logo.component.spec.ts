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
    expect(svg.getAttribute('viewBox')).toBe('-4 2.17 341.77 95.83');
    expect(svg.getAttribute('height')).toBe('46');
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Traveler by Serbaros');
    expect(svg.querySelectorAll('.f-ink').length).toBeGreaterThan(0);
    expect(svg.querySelector('.f-muted')).toBeNull();
  });

  it('full incluye la firma by Serbaros con --tr-muted', () => {
    const { svg } = render({ variant: 'full', height: 52 });
    expect(svg.getAttribute('viewBox')).toBe('-4 2.17 427.2 98.95');
    expect(svg.getAttribute('height')).toBe('52');
    expect(svg.querySelector('.f-muted')).not.toBeNull();
  });

  it('mark y mark-small renderizan solo el símbolo de la T', () => {
    const mark = render({ variant: 'mark', height: 48 }).svg;
    expect(mark.getAttribute('viewBox')).toBe('0 3 76 62');
    expect(mark.getAttribute('aria-label')).toBe('Traveler');
    expect(mark.querySelector('path.s-bg')).not.toBeNull();
    expect(mark.querySelector('.f-muted')).toBeNull();

    const small = render({ variant: 'mark-small', height: 26 }).svg;
    expect(small.getAttribute('viewBox')).toBe('0 3 76 62');
    expect(small.querySelector('path.s-bg')).toBeNull();
    expect(small.querySelector('rect.f-ink')).not.toBeNull();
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
