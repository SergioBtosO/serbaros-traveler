/** Puerto de salida: checksum SHA-256 en hexadecimal (ADR-005). Adaptador: `WebCryptoHasher`. */
export abstract class Hasher {
  abstract sha256(text: string): Promise<string>;
}
