/** Error esperado de negocio. `code` es estable (lo usan la UI y los tests); `message` es para depurar. */
export interface DomainError {
  readonly code: string;
  readonly message: string;
}

export const domainError = (code: string, message: string): DomainError => ({ code, message });
