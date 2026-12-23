export type DeviceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Reading `localStorage` itself throws when the browser blocks it. */
export function deviceStorage(): DeviceStorage {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
}
