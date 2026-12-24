#!/usr/bin/env node
/**
 * TV2-021: los permisos con los que la app oculta acciones son los de la matriz aprobada
 * (docs/architecture/backend/08-matriz-de-permisos.md, §2). En `api/` hace lo mismo `ContractDocsTest`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { permissionScope, TRIP_ROLES } from '../src/app/shared/kernel/domain/trip-permissions.ts';

const doc = fileURLToPath(
  new URL('../../docs/architecture/backend/08-matriz-de-permisos.md', import.meta.url),
);
const EXPECTED = 26;
const CELLS = { Sí: 'all', No: 'none', 'Solo propio': 'own' };
const ROW = /^\| `([a-z.-]+)`\s*\|.*\| (Sí|No)\s*\| (Sí|No|Solo propio)\s*\| (Sí|No)\s*\| `D-/gm;

const rows = [...readFileSync(doc, 'utf8').matchAll(ROW)];
const errors =
  rows.length === EXPECTED ? [] : [`Se esperaban ${EXPECTED} capacidades y hay ${rows.length}.`];
for (const [, capability, ...cells] of rows) {
  TRIP_ROLES.forEach((role, i) => {
    const actual = permissionScope(role, capability);
    if (actual !== CELLS[cells[i]]) {
      errors.push(`${capability} como ${role}: la app dice «${actual}» y la matriz «${cells[i]}».`);
    }
  });
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`Permisos: ${rows.length} capacidades iguales a la matriz.`);
