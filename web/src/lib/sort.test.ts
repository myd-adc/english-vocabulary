import { describe, expect, test } from "vitest";
import type { Word } from "../api/types";
import { sortWords } from "./sort";

const word = (id: number, w: string, created_at: string, extra: Partial<Word> = {}) =>
  ({ id, word: w, created_at, lapses: 0, reverse_lapses: 0, ease_factor: 2.5, reverse_ease_factor: 2.5, ...extra }) as Word;

const words = [
  word(1, "run", "2026-11-01T10:00:00Z", { ease_factor: 1.9 }),
  word(2, "Ache", "2026-12-01T10:00:00Z"),
  word(3, "borrow", "2026-10-01T10:00:00Z", { reverse_lapses: 3 }),
  word(4, "give up", "2026-12-01T10:00:00Z", { lapses: 1 }),
];
const order = (by: Parameters<typeof sortWords>[1]) => sortWords(words, by).map((w) => w.word);

describe("sorting words", () => {
  test("newest first; words added together keep the later one on top", () => {
    expect(order("new")).toEqual(["give up", "Ache", "run", "borrow"]);
  });
  test("oldest first", () => {
    expect(order("old")).toEqual(["borrow", "run", "Ache", "give up"]);
  });
  test("alphabetically, ignoring capitals", () => {
    expect(order("abc")).toEqual(["Ache", "borrow", "give up", "run"]);
  });
  test("hard first: forgotten most often in either direction, then the lowest ease", () => {
    expect(order("hard")).toEqual(["borrow", "give up", "run", "Ache"]);
  });
  test("the loaded list itself is not changed", () => {
    order("abc");
    expect(words.map((w) => w.id)).toEqual([1, 2, 3, 4]);
  });
});
