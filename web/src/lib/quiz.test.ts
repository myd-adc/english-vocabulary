import { expect, test, vi } from "vitest";
import type { Word } from "../api/types";

vi.mock("./speech", () => ({ canSpeak: () => false }));
const { QuizSession } = await import("./quiz");

const w = (id: number, word: string, translation: string, main: string | null = null) =>
  ({ id, word, translation, main_translation: main }) as Word;

const big = w(1, "big", "прикметник: великий, дорослий", "великий");
const large = w(2, "large", "прикметник: Великий, чималий", "чималий");
const others = [w(3, "kettle", "чайник"), w(4, "ache", "біль"), w(5, "invoice", "рахунок"), w(6, "wander", "блукати")];

/** Every option offered next to `card` over many random questions. */
function offered(card: Word, pool: Word[]) {
  const seen = new Set<string>();
  const session = new QuizSession([card], pool);
  for (let i = 0; i < 200; i++) {
    session.next()?.question.options.forEach((o) => seen.add(o.word));
    session.advance();
  }
  return seen;
}

test("a word that shares a meaning is never a wrong option", () => {
  expect(offered(big, [big, large, ...others])).toEqual(new Set(["big", "kettle", "ache", "invoice", "wander"]));
});

test("no question is asked when only synonyms could fill the options", () => {
  expect(new QuizSession([big], [big, large, others[0]!, others[1]!]).next()).toBeNull();
});
