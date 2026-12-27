#!/usr/bin/env node
/**
 * TV2-028: cada código `ACCOUNT_*` que usa la app tiene su texto en inglés (shared/i18n/error-texts.ts), y
 * no sobra ninguno. Las claves de los diccionarios `*.texts.ts` las comprueba el compilador.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/app/', import.meta.url));
const TEXTS = join('shared', 'i18n', 'error-texts.ts');
const used = new Map();
for (const file of readdirSync(src, { recursive: true })) {
  if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith(TEXTS)) continue;
  const code = readFileSync(join(src, file), 'utf8');
  for (const [, name] of code.matchAll(/'(ACCOUNT_[A-Z_]+[A-Z])'/g)) used.set(name, file);
}
const translated = new Set(
  [...readFileSync(join(src, TEXTS), 'utf8').matchAll(/^ {2}(ACCOUNT_[A-Z_]+):/gm)].map(
    (m) => m[1],
  ),
);
const errors = [
  ...[...used]
    .filter(([code]) => !translated.has(code))
    .map(([code, file]) => `${code} (${file}) no tiene texto en inglés.`),
  ...[...translated].filter((code) => !used.has(code)).map((code) => `${code} ya no se usa.`),
];
if (translated.size === 0) errors.push('No se encontró ningún texto: revisa el patrón.');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`Textos: ${used.size} códigos de la cuenta, todos en inglés.`);
