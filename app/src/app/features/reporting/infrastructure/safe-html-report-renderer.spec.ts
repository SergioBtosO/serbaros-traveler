import { sampleReport } from '../testing/report-fixtures';
import { SafeHtmlReportRenderer } from './safe-html-report-renderer';
import { html, imageDataUrl, safeColor, toHtmlString } from './safe-html';

describe('SafeHtmlReportRenderer (TV1-037, INF-1, INF-3, ADR-016)', () => {
  const renderer = new SafeHtmlReportRenderer();

  it('escapa etiquetas y comillas para prevenir XSS y valida colores e imágenes', async () => {
    const snippet = html`<p style="color:${safeColor('red')}">${'<script>alert(1)</script>'}</p>`;
    expect(toHtmlString(snippet)).toBe(
      '<p style="color:#94a3b8">&lt;script&gt;alert(1)&lt;/script&gt;</p>',
    );
    expect(await imageDataUrl(new Blob(['<svg></svg>'], { type: 'image/svg+xml' }))).toBeNull();
    const png = await imageDataUrl(new Blob([new Uint8Array([0x89, 0x50])], { type: 'image/png' }));
    expect(png).not.toBeNull();
  });

  it('genera Word (.doc HTML con BOM) y HTML (sin BOM) con contenido escapado', async () => {
    const model = sampleReport({
      header: {
        ...sampleReport().header,
        title: 'Viaje <Seguro> & "Prueba"',
      },
    });
    const doc = await renderer.render(model, 'doc');
    expect(doc.mimeType).toBe('application/msword;charset=utf-8');
    expect(doc.content.startsWith('\uFEFF')).toBe(true);
    expect(doc.content).toContain('Viaje &lt;Seguro&gt; &amp; &quot;Prueba&quot;');

    const web = await renderer.render(model, 'html');
    expect(web.mimeType).toBe('text/html;charset=utf-8');
    expect(web.content.startsWith('\uFEFF')).toBe(false);
    expect(web.content).toContain('Viaje &lt;Seguro&gt;');
  });
});
