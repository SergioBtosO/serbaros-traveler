import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/**
 * Barras con scroll horizontal (subpestañas, filtros, rutas): cuando hay más contenido a un lado, ese
 * borde se desvanece en vez de cortar el texto en seco. Marca el elemento con `data-fade-start` /
 * `data-fade-end`; la máscara está en `styles.css` (`[trScrollFade]`).
 */
@Directive({ selector: '[trScrollFade]' })
export class ScrollFadeDirective {
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      el.toggleAttribute('data-fade-start', el.scrollLeft > 4);
      el.toggleAttribute('data-fade-end', max - el.scrollLeft > 4);
    };
    let observer: ResizeObserver | null = null;
    afterNextRender(() => {
      update();
      el.addEventListener('scroll', update, { passive: true });
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(update);
        observer.observe(el);
        for (const child of Array.from(el.children)) observer.observe(child);
      }
    });
    inject(DestroyRef).onDestroy(() => {
      el.removeEventListener('scroll', update);
      observer?.disconnect();
    });
  }
}
