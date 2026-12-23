import { describe, expect, test } from "vitest";
import type { Word } from "../api/types";
import { edited, newDeck, progress, rateHead, takeBatch, without } from "./deck";

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, word: `w${i + 1}` }) as Word);
const ids = (ws: Word[]) => ws.map((w) => w.id);

describe("a session takes a portion of the queue", () => {
  test("the words waiting longest come first, the rest stay for later", () => {
    const { batch, left } = takeBatch(words(45));
    expect(ids(batch).sort((a, b) => a - b)).toEqual(ids(words(20)));
    expect(left).toBe(25);
  });

  test("a short queue is taken whole", () => {
    const { batch, left } = takeBatch(words(3));
    expect(batch).toHaveLength(3);
    expect(left).toBe(0);
  });
});

describe("a forgotten word comes back in the same session", () => {
  test("after a few other words", () => {
    expect(ids(rateHead(newDeck(words(8)), 0).queue)).toEqual([2, 3, 4, 5, 6, 1, 7, 8]);
  });

  test("at the end when few are left, even if it is the only one", () => {
    expect(ids(rateHead(newDeck(words(2)), 0).queue)).toEqual([2, 1]);
    expect(ids(rateHead(newDeck(words(1)), 0).queue)).toEqual([1]);
  });

  test("until it is recalled; it is counted and marked as rated once", () => {
    let deck = rateHead(newDeck(words(1)), 0);
    expect(deck.rated.has(1)).toBe(true);
    deck = rateHead(deck, 0);
    expect(deck.queue).toHaveLength(1);
    deck = rateHead(deck, 4);
    expect(deck.queue).toHaveLength(0);
    expect(deck.rated.size).toBe(1);
  });

  test("a recalled word, even a hard one, does not come back", () => {
    expect(ids(rateHead(newDeck(words(2)), 3).queue)).toEqual([2]);
  });
});

test("progress counts cards, and repeats add to the total", () => {
  const deck = newDeck(words(3));
  expect(progress(deck)).toBe("1 / 3");
  expect(progress(rateHead(deck, 4))).toBe("2 / 3");
  expect(progress(rateHead(deck, 0))).toBe("2 / 4");
});

test("editing and deleting reach the word wherever it waits", () => {
  const deck = rateHead(newDeck(words(3)), 0);
  expect(edited(deck, { id: 1, word: "new" } as Word).queue.at(-1)?.word).toBe("new");
  expect(ids(without(deck, 1).queue)).toEqual([2, 3]);
});
