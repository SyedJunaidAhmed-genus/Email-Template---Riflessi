/** FNV-1a 32-bit (SPEC 6.6). Stable, not Math.random(). */

export function fnv1a32(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function bucket10000(input: string): number {
  return fnv1a32(input) % 10000;
}
