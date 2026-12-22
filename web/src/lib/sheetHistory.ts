// The phone's back button or gesture closes an open sheet instead of leaving the screen: while a sheet
// is open the browser history holds one extra step for the same address.

const openSheet = (): unknown => (window.history.state as { sheet?: string } | null)?.sheet;

/** Call when a sheet opens; call the returned function when it closes. */
export function holdBack(close: () => void): () => void {
  // Unique across reloads: the browser keeps the state of an entry left by a reload.
  const id = `${Date.now()}-${Math.random()}`;
  // The router's own data (key, idx) stays, so it sees the same location on the way back.
  window.history.pushState({ ...(window.history.state as object | null), sheet: id }, "");
  const onPop = () => {
    if (openSheet() !== id) close();
  };
  window.addEventListener("popstate", onPop);
  return () => {
    window.removeEventListener("popstate", onPop);
    // Closed with a button: take the extra step out, unless the app has already moved on.
    if (openSheet() === id) window.history.back();
  };
}

/** Closes the open sheet and waits until its history step is gone; needed before navigating away. */
export function leaveSheet(): Promise<void> {
  if (!openSheet()) return Promise.resolve();
  return new Promise((resolve) => {
    window.addEventListener("popstate", () => resolve(), { once: true });
    window.history.back();
  });
}
