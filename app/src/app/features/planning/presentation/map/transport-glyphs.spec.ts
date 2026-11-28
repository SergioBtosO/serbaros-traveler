import { TRANSPORT_MODES } from '@/shared/kernel/domain/transport-mode';
import { parseGlyphs, TRANSPORT_GLYPHS } from './transport-glyphs';

describe('Iconos del transporte en la insignia (P14)', () => {
  it('cada medio tiene geometría', () => {
    for (const mode of TRANSPORT_MODES) expect(TRANSPORT_GLYPHS[mode].length).toBeGreaterThan(0);
  });

  it('solo conserva la geometría: nada de estilos, eventos ni enlaces', () => {
    const glyphs = parseGlyphs(
      '<svg><path d="M1 1" style="x" onclick="y"></path><circle cx="2" cy="3" r="4" href="z"/></svg>',
    );
    expect(glyphs).toEqual([
      { tag: 'path', attrs: { d: 'M1 1' } },
      { tag: 'circle', attrs: { cx: '2', cy: '3', r: '4' } },
    ]);
  });
});
