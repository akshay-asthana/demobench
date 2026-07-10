import { randomBytes } from 'node:crypto';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Time-prefixed, URL-safe id. Sorts by creation order; see the hosted repo. */
export function createId(): string {
  const time = Date.now().toString(36).padStart(8, '0');

  let random = '';
  for (const byte of randomBytes(12)) {
    random += ALPHABET[byte % ALPHABET.length];
  }

  return `${time}${random}`;
}
