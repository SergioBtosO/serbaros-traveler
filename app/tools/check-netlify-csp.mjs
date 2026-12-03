#!/usr/bin/env node
/**
 * Verifica que la cabecera Content-Security-Policy de netlify.toml coincide exactamente con
 * app/tools/csp.mjs (fuente única de verdad, ADR-016 / D-59).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CSP } from './csp.mjs';

const netlifyTomlPath = resolve(import.meta.dirname, '../../netlify.toml');
const toml = readFileSync(netlifyTomlPath, 'utf8');
const match = toml.match(/^\s*Content-Security-Policy\s*=\s*"([^"]+)"/m);

if (!match) {
  console.error('No se encontró Content-Security-Policy en netlify.toml');
  process.exit(1);
}

if (match[1] !== CSP) {
  console.error('Desalineación de CSP entre app/tools/csp.mjs y netlify.toml:');
  console.error('  csp.mjs:     ', CSP);
  console.error('  netlify.toml:', match[1]);
  process.exit(1);
}

console.log('✓ netlify.toml coincide exactamente con CSP de app/tools/csp.mjs');
