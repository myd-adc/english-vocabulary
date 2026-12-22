import { beforeEach, expect, test, vi } from "vitest";
import { ApiError } from "../api/apiError";
import { createRatingQueue } from "./ratings";
import type { Rating } from "./ratings";

const rating = (id: number): Rating => ({ id, quality: 4, direction: "forward", due: "2026-12-22" });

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

test("ratings are sent in order and forgotten once saved", async () => {
  const sent: number[] = [];
  const q = createRatingQueue("k", async (r) => void sent.push(r.id), storage);
  q.add(rating(1));
  q.add(rating(2));
  await q.flush();
  expect(sent).toEqual([1, 2]);
  expect(q.pending()).toEqual([]);
  expect(disk.size).toBe(0);
});

test("a rating that could not be sent is kept and sent later", async () => {
  let online = false;
  const sent: number[] = [];
  const send = async (r: Rating) => {
    if (!online) throw new TypeError("Failed to fetch");
    sent.push(r.id);
  };
  const q = createRatingQueue("k", send, storage);
  q.add(rating(1));
  await q.flush();
  expect(q.pending()).toEqual([rating(1)]);
  online = true;
  await q.flush();
  expect(sent).toEqual([1]);
  expect(q.pending()).toEqual([]);
});

test("unsent ratings survive closing the app", async () => {
  const q = createRatingQueue("k", () => Promise.reject(new TypeError("offline")), storage);
  q.add(rating(1));
  await q.flush();
  expect(createRatingQueue("k", async () => {}, storage).pending()).toEqual([rating(1)]);
});

test.each([500, 503, 429, 401])("a %i keeps the rating", async (status) => {
  const q = createRatingQueue("k", () => Promise.reject(new ApiError(status)), storage);
  q.add(rating(1));
  await q.flush();
  expect(q.pending()).toHaveLength(1);
});

test.each([404, 422])("a %i drops the rating and goes on: it can never succeed", async (status) => {
  const sent: number[] = [];
  const send = async (r: Rating) => {
    if (r.id === 1) throw new ApiError(status);
    sent.push(r.id);
  };
  const q = createRatingQueue("k", send, storage);
  q.add(rating(1));
  q.add(rating(2));
  await q.flush();
  expect(sent).toEqual([2]);
  expect(q.pending()).toEqual([]);
});

test("a rating added while sending is sent by the same run", async () => {
  const sent: number[] = [];
  const q = createRatingQueue("k", async (r) => {
    sent.push(r.id);
    if (r.id === 1) q.add(rating(2));
  }, storage);
  q.add(rating(1));
  await q.flush();
  expect(sent).toEqual([1, 2]);
});

test("two flushes at once send a rating only once", async () => {
  const send = vi.fn(async () => {});
  const q = createRatingQueue("k", send, storage);
  q.add(rating(1));
  await Promise.all([q.flush(), q.flush()]);
  expect(send).toHaveBeenCalledTimes(1);
});

test("damaged or blocked storage does not break studying", async () => {
  disk.set("k", "{oops");
  expect(createRatingQueue("k", async () => {}, storage).pending()).toEqual([]);
  const blocked = { ...storage, setItem: () => { throw new Error("quota"); } };
  const q = createRatingQueue("k2", () => Promise.reject(new TypeError("offline")), blocked);
  q.add(rating(1));
  await q.flush();
  expect(q.pending()).toHaveLength(1);
});
