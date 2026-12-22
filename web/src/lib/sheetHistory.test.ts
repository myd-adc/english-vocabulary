import { beforeEach, describe, expect, test, vi } from "vitest";
import { holdBack, leaveSheet } from "./sheetHistory";

/** A minimal browser history: `back` fires popstate later, like the real one. */
function fakeWindow(initial: unknown = { key: "home", idx: 0 }) {
  const entries: unknown[] = [initial];
  let at = 0;
  const target = new EventTarget();
  const history = {
    get state() {
      return entries[at];
    },
    pushState(state: unknown) {
      entries.splice(at + 1, Infinity, state);
      at++;
    },
    back() {
      setTimeout(() => {
        if (at > 0) at--;
        target.dispatchEvent(new Event("popstate"));
      });
    },
  };
  vi.stubGlobal("window", {
    history,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  });
  return { history, position: () => at };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("back closes an open sheet", () => {
  let w: ReturnType<typeof fakeWindow>;
  beforeEach(() => {
    w = fakeWindow();
  });

  test("back closes the sheet and stays on the screen", async () => {
    const close = vi.fn();
    const release = holdBack(close);
    w.history.back();
    await settle();
    release();
    await settle();
    expect(close).toHaveBeenCalledTimes(1);
    expect(w.position()).toBe(0);
  });

  test("closing with a button leaves no extra step behind", async () => {
    const close = vi.fn();
    holdBack(close)();
    await settle();
    expect(w.position()).toBe(0);
    expect(close).not.toHaveBeenCalled();
  });

  test("the router's own entry data is kept", () => {
    holdBack(() => {});
    expect(w.history.state).toMatchObject({ key: "home", idx: 0 });
  });

  test("moving to another screen is not undone when the sheet goes away", async () => {
    const release = holdBack(() => {});
    w.history.pushState({ key: "topic", idx: 1 });
    release();
    await settle();
    expect(w.position()).toBe(2);
  });

  test("a sheet left open before a reload does not block the next one", async () => {
    w = fakeWindow();
    holdBack(() => {});
    const leftover = w.history.state;
    w = fakeWindow(leftover);
    const close = vi.fn();
    holdBack(close);
    w.history.back();
    await settle();
    expect(close).toHaveBeenCalledTimes(1);
  });

  test("leaving on purpose waits until the step is gone", async () => {
    const close = vi.fn();
    holdBack(close);
    await leaveSheet();
    expect(w.position()).toBe(0);
    expect(close).toHaveBeenCalledTimes(1);
    await leaveSheet(); // nothing open: returns at once
    expect(w.position()).toBe(0);
  });
});
