import { describe, expect, test } from "vitest";
import type { Section } from "../api/types";
import { startLabel } from "./session";

const topic = (name: string, words: number, due: number, due_reverse: number): Section => ({ name, words, due, due_reverse });
const work = topic("Робота", 10, 3, 1);
const home = topic("Дім", 5, 2, 0);

describe("the start button says how many words are waiting", () => {
  test("cards count the due words of the chosen topics", () => {
    expect(startLabel([work, home], "cards", "forward")).toBe("Почати: 5 слів");
  });

  test("the other direction has its own schedule", () => {
    expect(startLabel([work, home], "cards", "reverse")).toBe("Почати: 1 слово");
  });

  test("the quiz asks every word, due or not", () => {
    expect(startLabel([work, home], "quiz", "forward")).toBe("Почати: 15 слів");
  });

  test("a long queue is offered in portions, the quiz is not", () => {
    const big = topic("Усе", 300, 140, 0);
    expect(startLabel([big], "cards", "forward")).toBe("Почати: 20 слів");
    expect(startLabel([big], "quiz", "forward")).toBe("Почати: 300 слів");
  });

  test("nothing due is not a zero", () => {
    expect(startLabel([home], "cards", "reverse")).toBe("На сьогодні слів немає");
  });

  test("no topics chosen", () => {
    expect(startLabel([], "cards", "forward")).toBe("Почати");
  });
});
