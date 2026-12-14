import { buttonVariants } from './button.variants';

describe('buttonVariants', () => {
  it('incluye interacción táctil, anillo de foco, transición y opacidad al deshabilitar en la base', () => {
    const classes = buttonVariants();
    expect(classes).toContain('touch-manipulation');
    expect(classes).toContain('transition-all');
    expect(classes).toContain('duration-150');
    expect(classes).toContain('active:scale-[0.97]');
    expect(classes).toContain('focus-visible:outline-none');
    expect(classes).toContain('focus-visible:ring-2');
    expect(classes).toContain('focus-visible:ring-teal-400/60');
    expect(classes).toContain('disabled:opacity-35');
    expect(classes).toContain('disabled:pointer-events-none');
  });

  it('aplica la escala adaptable por dispositivo y hit-target 44×44px en variantes compactas e icono', () => {
    const lg = buttonVariants({ zSize: 'lg' });
    expect(lg).toContain('h-12');
    expect(lg).toContain('md:h-11');
    expect(lg).toContain('md:w-auto');
    expect(lg).toContain('lg:h-10');

    const def = buttonVariants({ zSize: 'default' });
    expect(def).toContain('h-10');
    expect(def).toContain('md:h-9');
    expect(def).toContain('lg:h-9');
    expect(def).toContain('after:-inset-y-1');

    const sm = buttonVariants({ zSize: 'sm' });
    expect(sm).toContain('h-9');
    expect(sm).toContain('md:h-8');
    expect(sm).toContain('lg:h-8');
    expect(sm).toContain('after:-inset-1.5');
    expect(sm).toContain('lg:after:hidden');

    const icon = buttonVariants({ zSize: 'icon' });
    expect(icon).toContain('size-9');
    expect(icon).toContain('md:size-8');
    expect(icon).toContain('lg:size-8');
    expect(icon).toContain('after:-inset-1.5');
    expect(icon).toContain('lg:after:hidden');
  });

  it('aplica cuerpo visual consistente en variantes outline y destructive', () => {
    const outline = buttonVariants({ zType: 'outline' });
    expect(outline).toContain('border-border/80');
    expect(outline).toContain('bg-background/60');

    const destructive = buttonVariants({ zType: 'destructive' });
    expect(destructive).toContain('border-rose-500/30');
    expect(destructive).toContain('bg-rose-500/10');
    expect(destructive).toContain('text-rose-700');
    expect(destructive).toContain('dark:text-rose-400');
  });
});
