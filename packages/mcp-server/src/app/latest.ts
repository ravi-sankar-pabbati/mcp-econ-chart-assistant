/** Hands out tickets; only the most recently issued one is still current. */
export function createLatestGuard() {
  let latest = 0;
  return () => {
    const ticket = ++latest;
    return () => ticket === latest;
  };
}
