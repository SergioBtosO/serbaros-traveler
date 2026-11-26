/**
 * Lo lanza un repositorio cuando otra escritura (otra pestaña) guardó antes una versión más nueva de
 * la misma raíz (control optimista por `version`, ADR-019, O2). Nunca se pisa la otra escritura: el
 * caso de uso devuelve un error y la UI vuelve a cargar.
 */
export class ConcurrencyConflictError extends Error {
  override readonly name = 'ConcurrencyConflictError';
  constructor(
    readonly aggregate: string,
    readonly id: string,
  ) {
    super(`${aggregate} ${id} cambió mientras se editaba`);
  }
}
