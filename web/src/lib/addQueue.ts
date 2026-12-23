import { ApiError } from "../api/apiError";
import type { QuickAddResult } from "../api/types";
import { settleAdd, submitAdd } from "./adds";
import type { Add, AddOutcome } from "./adds";
import type { DeviceStorage } from "./storage";

interface Options {
  /** Where unfinished words are kept on the device; one key per account. */
  key: string;
  send: (input: string) => Promise<QuickAddResult>;
  storage: DeviceStorage;
  /** Puts a refused word back into the capture field; false when the next one is already being typed. */
  giveBack: (input: string) => boolean;
  onCreated: () => void;
}

export type AddQueue = ReturnType<typeof createAddQueue>;

const TRY_LATER = [401, 403, 408, 429, 502, 503, 504];
/** No connection, or the server is asleep: the word itself is fine. Anything else is about this word. */
const tryLater = (err: unknown) => !(err instanceof ApiError) || TRY_LATER.includes(err.status);

const queued = (a: Add) => a.status === "pending" || a.status === "waiting";

/** Words sent from the capture field and their cards. Unfinished ones stay on the device until they are done. */
export function createAddQueue({ key, send, storage, giveBack, onCreated }: Options) {
  let list = load();
  let nextId = list.length + 1;
  let stopped = false;
  let running: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  function load(): Add[] {
    try {
      const saved: unknown = JSON.parse(storage.getItem(key) ?? "[]");
      if (!Array.isArray(saved)) return [];
      return saved
        .filter((a): a is { input: string; status?: unknown } => typeof a?.input === "string" && a.input !== "")
        .map(({ input, status }, i) =>
          status === "not_english" || status === "unavailable" || status === "error"
            ? { id: i + 1, input, status, stuck: true }
            : { id: i + 1, input, status: "waiting" },
        );
    } catch {
      return [];
    }
  }

  function update(next: Add[]) {
    list = next;
    const unfinished = list.filter((a) => queued(a) || a.stuck).map(({ input, status }) => ({ input, status }));
    try {
      if (unfinished.length) storage.setItem(key, JSON.stringify(unfinished));
      else storage.removeItem(key);
    } catch {
      // storage blocked or full: the words still live until the app is closed
    }
    listeners.forEach((l) => l());
  }

  const mark = (status: "pending" | "waiting") =>
    update(list.map((a) => (queued(a) ? { id: a.id, input: a.input, status, late: a.late || status === "waiting" } : a)));

  // One word at a time: each translation sees the topics the previous one created.
  async function run() {
    if (list.some((a) => a.status === "waiting")) mark("pending");
    let next: Add | undefined;
    while (!stopped && (next = list.find(queued))) {
      const { id, input } = next;
      let outcome: AddOutcome;
      try {
        const r = await send(input);
        if ((r.status === "created" || r.status === "exists") && r.word) outcome = { status: r.status, word: r.word };
        else outcome = { status: r.status === "not_english" ? "not_english" : "unavailable" };
      } catch (err) {
        if (tryLater(err)) return mark("waiting");
        outcome = { status: "error" };
      }
      // Give a refused word back for correction, but not one typed long ago: its card stays instead.
      const restored = !("word" in outcome) && !list.find((a) => a.id === id)?.late && giveBack(input);
      update(settleAdd(list, id, outcome, restored));
      if (outcome.status === "created") onCreated();
    }
  }

  return {
    adds: () => list,
    add: (input: string) => update(submitAdd(list, nextId++, input)),
    change: (fn: (adds: Add[]) => Add[]) => update(fn(list)),
    /** Sends what is queued, oldest first; stops when there is no connection. Never rejects. */
    flush: () => (running ??= run().finally(() => (running = null))),
    start: () => void (stopped = false),
    /** Signed out: words left here must not go to the next person's dictionary. */
    stop: () => void (stopped = true),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
