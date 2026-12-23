import { beforeEach, expect, test, vi } from "vitest";
import { ApiError } from "../api/apiError";
import type { QuickAddResult, Word } from "../api/types";
import { createAddQueue } from "./addQueue";

const KEY = "glossa-adds:u1";
const created = (input: string): QuickAddResult => ({ status: "created", input, word: { id: input.length, word: input } as Word });
const offline = () => Promise.reject(new TypeError("Failed to fetch"));

let disk: Map<string, string>;
let storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
beforeEach(() => {
  disk = new Map();
  storage = {
    getItem: (k) => disk.get(k) ?? null,
    setItem: (k, v) => void disk.set(k, v),
    removeItem: (k) => void disk.delete(k),
  };
});

function open(send: (input: string) => Promise<QuickAddResult>, giveBack = (_: string) => false) {
  const onCreated = vi.fn();
  const q = createAddQueue({ key: KEY, send, storage, giveBack, onCreated });
  const states = () => q.adds().map((a) => `${a.input}:${a.status}`);
  return { q, states, onCreated };
}

test("a word is sent, shown and not kept on the device", async () => {
  const { q, states, onCreated } = open(async (w) => created(w));
  q.add("run");
  expect(states()).toEqual(["run:pending"]);
  await q.flush();
  expect(states()).toEqual(["run:created"]);
  expect(onCreated).toHaveBeenCalledTimes(1);
  expect(disk.size).toBe(0);
});

test("words added without a connection wait and are sent in order later", async () => {
  let online = false;
  const sent: string[] = [];
  const { q, states } = open(async (w) => {
    if (!online) return offline();
    sent.push(w);
    return created(w);
  });
  q.add("run");
  q.add("serendipity");
  await q.flush();
  expect(states()).toEqual(["run:waiting", "serendipity:waiting"]);
  online = true;
  await q.flush();
  expect(sent).toEqual(["run", "serendipity"]);
  expect(states()).toEqual(["serendipity:created"]);
  expect(disk.size).toBe(0);
});

test("waiting words survive closing the app", async () => {
  const first = open(offline);
  first.q.add("run");
  await first.q.flush();
  const { q, states } = open(async (w) => created(w));
  expect(states()).toEqual(["run:waiting"]);
  await q.flush();
  expect(states()).toEqual(["run:created"]);
});

test("a word whose answer never came is sent again after a restart", () => {
  open(() => new Promise(() => {})).q.add("run");
  expect(open(offline).states()).toEqual(["run:waiting"]);
});

test.each([401, 403, 429, 502, 503, 504])("a %i keeps the word waiting", async (status) => {
  const { q, states } = open(() => Promise.reject(new ApiError(status, "")));
  q.add("run");
  await q.flush();
  expect(states()).toEqual(["run:waiting"]);
});

test.each([422, 500])("a %i on one word does not hold up the next one", async (status) => {
  const { q, states } = open(async (w) => {
    if (w === "bad") throw new ApiError(status, "");
    return created(w);
  });
  q.add("bad");
  q.add("run");
  await q.flush();
  expect(states()).toEqual(["bad:error", "run:created"]);
});

test("a word refused right away goes back to the field", async () => {
  const giveBack = vi.fn(() => true);
  const { q } = open(async (input) => ({ status: "not_english", input, word: null }), giveBack);
  q.add("asdf");
  await q.flush();
  expect(giveBack).toHaveBeenCalledWith("asdf");
  expect(q.adds()[0]).toMatchObject({ status: "not_english", stuck: false });
});

test("a word refused after waiting keeps its card, also after a restart", async () => {
  let online = false;
  const giveBack = vi.fn(() => true);
  const { q } = open(async (input) => (online ? { status: "unavailable", input, word: null } : offline()), giveBack);
  q.add("asdf");
  await q.flush();
  online = true;
  await q.flush();
  expect(giveBack).not.toHaveBeenCalled();
  expect(q.adds()[0]).toMatchObject({ status: "unavailable", stuck: true });
  expect(open(offline).states()).toEqual(["asdf:unavailable"]);
});

test("a removed word is not sent", async () => {
  const send = vi.fn(offline);
  const { q } = open(send);
  q.add("run");
  await q.flush();
  q.change((adds) => adds.filter((a) => a.input !== "run"));
  await q.flush();
  expect(send).toHaveBeenCalledTimes(1);
  expect(disk.size).toBe(0);
});

test("the same word added twice while waiting is sent once", async () => {
  const { q, states } = open(offline);
  q.add("run");
  await q.flush();
  q.add("Run");
  await q.flush();
  expect(states()).toEqual(["Run:waiting"]);
});

test("a word added while sending goes out in the same run, once", async () => {
  const sent: string[] = [];
  const { q } = open(async (w) => {
    sent.push(w);
    if (w === "run") q.add("walk");
    return created(w);
  });
  q.add("run");
  await Promise.all([q.flush(), q.flush()]);
  expect(sent).toEqual(["run", "walk"]);
});

test("after a sign-out the rest is not sent with the next person's account", async () => {
  const sent: string[] = [];
  const { q } = open(async (w) => {
    sent.push(w);
    q.stop();
    return created(w);
  });
  q.add("run");
  q.add("walk");
  await q.flush();
  expect(sent).toEqual(["run"]);
  expect(open(offline).states()).toEqual(["walk:waiting"]);
});

test("damaged or blocked storage does not break adding", async () => {
  disk.set(KEY, '{"oops"');
  expect(open(offline).states()).toEqual([]);
  disk.set(KEY, '[null, 5, {"input": 7}, {"input": "run", "status": "created"}]');
  expect(open(offline).states()).toEqual(["run:waiting"]);
  storage.setItem = () => {
    throw new Error("quota");
  };
  const { q, states } = open(offline);
  q.add("walk");
  await q.flush();
  expect(states()).toContain("walk:waiting");
});
