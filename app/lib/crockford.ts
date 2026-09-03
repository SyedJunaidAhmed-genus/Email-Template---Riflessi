/** Crockford base32 without I, L, O, U (SPEC 13.2). */
export const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function randomCrockford(length = 8, bytes?: Uint8Array): string {
  const source = bytes && bytes.length >= length ? bytes : new Uint8Array(length);
  if (!bytes || bytes.length < length) {
    const cryptoObj = globalThis.crypto;
    if (cryptoObj?.getRandomValues) cryptoObj.getRandomValues(source);
    else {
      for (let i = 0; i < length; i += 1) source[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = "";
  for (let i = 0; i < length; i += 1) out += CROCKFORD[source[i] % 32];
  return out;
}

export function sanitizeCodePrefix(raw: string | null | undefined): string {
  const cleaned = String(raw || "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();
  return cleaned || "WELCOME";
}

/** Unique codes look like WELCOME-7HG2KX4M. */
export function uniqueDiscountCode(prefix: string, bytes?: Uint8Array): string {
  return `${sanitizeCodePrefix(prefix)}-${randomCrockford(8, bytes)}`;
}
