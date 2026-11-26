import { Hasher } from '../../application/hasher';

/** Adaptador de `Hasher` con Web Crypto (`crypto.subtle.digest('SHA-256')`) sobre UTF-8. */
export class WebCryptoHasher extends Hasher {
  async sha256(text: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
}
