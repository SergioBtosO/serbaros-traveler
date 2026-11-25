#!/usr/bin/env node
/**
 * Autoprueba de las reglas de arquitectura (segunda opinión S01, m3).
 *
 * Copia los fixtures de `fixtures/src` y la configuración real del repo (.dependency-cruiser.cjs y
 * eslint.config.js) a `app/.arch-selftest/`. Ejecuta dependency-cruiser y ESLint sobre esa copia
 * y exige que salgan exactamente las infracciones de `expected.json`: ni una menos (una regla rota
 * o con un hueco) ni una más (un falso positivo en código válido).
 *
 * Uso: npm run arch:selftest
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..', '..');
const work = join(app, '.arch-selftest');

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
cpSync(join(here, 'fixtures', 'src'), join(work, 'src'), { recursive: true });
for (const file of ['.dependency-cruiser.cjs', 'eslint.config.js'])
  cpSync(join(app, file), join(work, file));
writeFileSync(
  join(work, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: {
      strict: true,
      module: 'preserve',
      target: 'ES2022',
      paths: { '@/*': ['./src/app/*'] },
    },
  }),
);

/** Ejecuta una herramienta y devuelve su salida JSON aunque termine con código de error (hay infracciones a propósito). */
function runJson(script, args) {
  try {
    return JSON.parse(
      execFileSync(process.execPath, [script, ...args], {
        cwd: work,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      }),
    );
  } catch (error) {
    if (error.stdout) return JSON.parse(error.stdout);
    throw error;
  }
}

const actual = {};
const add = (file, tag) => (actual[file] ??= []).push(tag);

const cruise = runJson(
  join(app, 'node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs'),
  ['src', '--config', '.dependency-cruiser.cjs', '--output-type', 'json'],
);
for (const v of cruise.summary.violations) add(v.from, `dc:${v.rule.name}`);

const lint = runJson(join(app, 'node_modules', 'eslint', 'bin', 'eslint.js'), [
  'src',
  '--format',
  'json',
]);
for (const result of lint) {
  const file = relative(work, result.filePath).split('\\').join('/');
  for (const m of result.messages)
    add(file, `eslint:${m.message.match(/DR-\d+[a-z]?/)?.[0] ?? m.ruleId}`);
}

const expected = JSON.parse(readFileSync(join(here, 'expected.json'), 'utf8')).violations;
const files = new Set([...Object.keys(expected), ...Object.keys(actual)]);
const problems = [];
let total = 0;
for (const file of [...files].sort()) {
  const want = [...(expected[file] ?? [])].sort();
  const got = [...(actual[file] ?? [])].sort();
  total += want.length;
  if (JSON.stringify(want) !== JSON.stringify(got))
    problems.push(
      `  ${file}\n    esperado: ${want.join(', ') || '(nada)'}\n    obtenido: ${got.join(', ') || '(nada)'}`,
    );
}
rmSync(work, { recursive: true, force: true });

if (problems.length) {
  console.error(
    `✗ Autoprueba de arquitectura: ${problems.length} archivo(s) no dan las infracciones esperadas:\n${problems.join('\n')}`,
  );
  process.exit(1);
}
const rules = new Set(Object.values(expected).flat());
console.log(
  `✓ Autoprueba de arquitectura: ${total} infracciones sembradas detectadas (${rules.size} reglas) y ningún falso positivo.`,
);
