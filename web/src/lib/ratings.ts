import { ApiError } from "../api/apiError";
import type { Direction } from "../api/types";

export interface Rating {
  id: number;
  quality: number;
  direction: Direction;
  /** The review date the card had: lets the server ignore a rating it already counted. */
  due: string;
}

export type RatingQueue = ReturnType<typeof createRatingQueue>;

/** The word is gone or the request is invalid: sending it again can never help. */
const hopeless = (err: unknown) => err instanceof ApiError && (err.status === 404 || err.status === 422);

/** Ratings waiting to be saved. They are kept on the device until the server has them. */
export function createRatingQueue(
  key: string,
  send: (rating: Rating) => Promise<unknown>,
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
) {
  let list = load();
  let failing = false;
  let running: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  function load(): Rating[] {
    try {
      const saved: unknown = JSON.parse(storage.getItem(key) ?? "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function update(next: Rating[]) {
    list = next;
    try {
      if (list.length) storage.setItem(key, JSON.stringify(list));
      else storage.removeItem(key);
    } catch {
      // storage blocked or full: the ratings still live until the app is closed
    }
    listeners.forEach((l) => l());
  }

  async function run() {
    let rating: Rating | undefined;
    while ((rating = list[0])) {
      try {
        await send(rating);
      } catch (err) {
        if (!hopeless(err)) {
          failing = true;
          listeners.forEach((l) => l());
          return;
        }
      }
      const done = rating;
      failing = false;
      update(list.filter((r) => r !== done));
    }
  }

  return {
    add: (rating: Rating) => update([...list, rating]),
    pending: () => list,
    /** How many ratings are stuck after a failed attempt (0 while all goes well). */
    unsaved: () => (failing ? list.length : 0),
    /** Sends what is waiting, oldest first; stops at the first failure. Never rejects. */
    flush: () => (running ??= run().finally(() => (running = null))),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
