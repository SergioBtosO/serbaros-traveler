#!/usr/bin/env node
/**
 * TV1-014 (segunda opinión S00, #4): esquema mínimo e invariante de suma 0,00 de los casos
 * financieros aprobados (docs/testing/casos-financieros-S00.json). Los tests de dominio contra
 * estos casos llegan en S04–S06; esto protege el archivo mientras tanto.
 * Uso: node tools/check-financial-cases.mjs [ruta]. Sin ruta, lee el archivo de docs/ de la raíz del repo.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file =
  process.argv[2] ??
  fileURLToPath(new URL('../../docs/testing/casos-financieros-S00.json', import.meta.url));
const data = JSON.parse(readFileSync(file, 'utf8'));
const errors = [];
const fail = (msg) => errors.push(msg);

const REQUIRED = ['id', 'title', 'rules', 'decisions', 'input', 'legacy', 'v1Expected'];
const ID = /^[A-Z]{3}-\d{2}$/;
const DECISION = /^D-\d{2}$/;
const RULE = /^RN-\d{2}$/;
const AMOUNT = /^-?\d+\.\d{2}$/;

if (!data.meta || !Array.isArray(data.cases))
  fail('El archivo debe tener "meta" y "cases" (array).');
const cases = Array.isArray(data.cases) ? data.cases : [];
if (cases.length === 0) fail('No hay casos.');

const seen = new Set();
const cents = (s) => {
  const neg = s.startsWith('-');
  const [i, d] = s.replace('-', '').split('.');
  const v = Number(i) * 100 + Number(d);
  return neg ? -v : v;
};

let netChecks = 0;
function walkNets(node, path, id) {
  if (Array.isArray(node)) return node.forEach((v, i) => walkNets(v, `${path}[${i}]`, id));
  if (!node || typeof node !== 'object') return;
  for (const [k, v] of Object.entries(node)) {
    if (k === 'net' && v && typeof v === 'object' && !Array.isArray(v)) {
      netChecks++;
      const amounts = Object.entries(v);
      for (const [who, amount] of amounts) {
        if (typeof amount !== 'string' || !AMOUNT.test(amount))
          fail(
            `${id} ${path}.net.${who}: importe "${amount}" no es una cadena decimal con 2 decimales.`,
          );
      }
      const total = amounts.reduce(
        (s, [, a]) => s + (typeof a === 'string' && AMOUNT.test(a) ? cents(a) : 0),
        0,
      );
      if (total !== 0) fail(`${id} ${path}.net suma ${(total / 100).toFixed(2)} en lugar de 0.00.`);
    } else {
      walkNets(v, `${path}.${k}`, id);
    }
  }
}

for (const c of cases) {
  const id = c?.id ?? '(sin id)';
  for (const key of REQUIRED) if (!(key in (c ?? {}))) fail(`${id}: falta "${key}".`);
  if (!ID.test(id)) fail(`${id}: el id debe tener el formato XXX-00.`);
  if (seen.has(id)) fail(`${id}: id duplicado.`);
  seen.add(id);
  if (!Array.isArray(c.decisions) || !c.decisions.every((d) => DECISION.test(d)))
    fail(`${id}: "decisions" debe ser una lista de D-xx.`);
  if (!Array.isArray(c.rules) || !c.rules.every((r) => RULE.test(r)))
    fail(`${id}: "rules" debe ser una lista de RN-xx.`);
  walkNets(c.v1Expected, 'v1Expected', id);
}

if (errors.length) {
  console.error(`✗ ${file}: ${errors.length} problema(s)`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(
  `✓ ${file}: ${cases.length} casos con esquema válido; ${netChecks} bloques "net" suman 0.00.`,
);
