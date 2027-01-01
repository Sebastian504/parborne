/**
 * Storage of its own for `?mock` on the live app, beside the rider's. Its keys lie outside the
 * app's prefix, so that no backup holds them.
 */
export function apart(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
  const own = (key: string) => `parborne-mock.${key}`;
  return {
    getItem: (key: string) => storage.getItem(own(key)),
    setItem: (key: string, value: string) => storage.setItem(own(key), value),
    removeItem: (key: string) => storage.removeItem(own(key)),
  };
}
