/** A read may fill the cache only if nothing invalidated it while the read was in flight. */
export function cacheMayStore(readGeneration: number, currentGeneration: number): boolean {
  return readGeneration === currentGeneration;
}
