/**
 * Builder de HTML seguro para los documentos descargables (ADR-016, D1c-7). Todo valor interpolado se
 * escapa (`& < > " '`, el legacy no escapaba `'`) salvo que sea un `SafeHtml` creado por este mismo
 * builder. No hay forma de convertir una cadena arbitraria en `SafeHtml` desde fuera del módulo: los
 * fragmentos de confianza son las plantillas literales del código y las imágenes de `imageDataUrl`.
 * El resultado es texto para un archivo: nunca se inyecta en el DOM de la app.
 */

const brand = Symbol('SafeHtml');

export interface SafeHtml {
  readonly [brand]: string;
}

type Value = string | number | SafeHtml | readonly SafeHtml[] | null | undefined | false;

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

const isSafe = (value: unknown): value is SafeHtml =>
  typeof value === 'object' && value !== null && brand in value;

function piece(value: Value): string {
  if (value === null || value === undefined || value === false) return '';
  if (Array.isArray(value)) return (value as readonly SafeHtml[]).map((v) => v[brand]).join('');
  if (isSafe(value)) return value[brand];
  return escapeHtml(String(value));
}

/** Plantilla etiquetada: el texto literal es de confianza; los valores se escapan. */
export function html(strings: TemplateStringsArray, ...values: readonly Value[]): SafeHtml {
  let out = strings[0] ?? '';
  values.forEach((value, i) => {
    out += piece(value) + (strings[i + 1] ?? '');
  });
  return { [brand]: out };
}

/** Hoja de estilos constante: la plantilla no admite valores, así que nada externo entra en el CSS. */
export function css(strings: TemplateStringsArray, ...values: readonly never[]): SafeHtml {
  if (values.length > 0 || strings.length !== 1) throw new Error('css no admite interpolaciones');
  return { [brand]: strings[0]!.replace(/<\//g, '<\\/') };
}

/** Texto final del documento. */
export const toHtmlString = (value: SafeHtml): string => value[brand];

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Color para un atributo `style`: solo hexadecimales; cualquier otra cosa cae al gris. */
export const safeColor = (color: string): string => (HEX_COLOR.test(color) ? color : '#94a3b8');

/** Tipos de imagen que se incrustan. SVG no: puede llevar scripts. */
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const DATA_URL = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i;

/**
 * `data:image` de un Blob generado por la app (portada comprimida o PNG del mapa). `null` si el tipo
 * no es PNG, JPEG o WebP o la lectura no da una URL `data:` bien formada.
 */
export async function imageDataUrl(blob: Blob | null): Promise<SafeHtml | null> {
  if (!blob || !IMAGE_TYPES.has(blob.type)) return null;
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer la imagen'));
    reader.readAsDataURL(blob);
  });
  return DATA_URL.test(url) ? { [brand]: url } : null;
}
