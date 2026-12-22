import { describe, expect, test } from "vitest";
import type { Word } from "../api/types";
import { changeWord, settleAdd, submitAdd } from "./adds";
import type { Add } from "./adds";

const word = (id: number, w: string) => ({ id, word: w }) as Word;
const statuses = (adds: Add[]) => adds.map((a) => `${a.input}:${a.status}`);

describe("adding several words in a row", () => {
  const two = submitAdd(submitAdd([], 1, "run"), 2, "walk");

  test("a second word waits next to the first", () => {
    expect(statuses(two)).toEqual(["run:pending", "walk:pending"]);
  });

  test("an earlier word that was saved makes room for the later one", () => {
    const adds = settleAdd(two, 1, { status: "created", word: word(7, "run") });
    expect(statuses(adds)).toEqual(["walk:pending"]);
  });

  test("the last word keeps its card", () => {
    const adds = settleAdd(submitAdd([], 1, "run"), 1, { status: "created", word: word(7, "run") });
    expect(statuses(adds)).toEqual(["run:created"]);
  });

  test("an earlier word that failed stays visible", () => {
    const adds = settleAdd(two, 1, { status: "error" }, false);
    expect(statuses(adds)).toEqual(["run:error", "walk:pending"]);
  });

  test("a failure that could not go back to the field survives the next submit", () => {
    const failed = settleAdd(two, 1, { status: "unavailable" }, false);
    expect(statuses(submitAdd(failed, 3, "jump"))).toEqual(["run:unavailable", "walk:pending", "jump:pending"]);
  });

  test("a failure whose word went back to the field is replaced by the next submit", () => {
    const failed = settleAdd(submitAdd([], 1, "rnu"), 1, { status: "not_english" }, true);
    expect(statuses(submitAdd(failed, 2, "run"))).toEqual(["run:pending"]);
  });

  test("submitting a failed word again replaces its card", () => {
    const failed = settleAdd(two, 1, { status: "error" }, false);
    expect(statuses(submitAdd(failed, 3, "run"))).toEqual(["walk:pending", "run:pending"]);
  });
});

describe("a word changed elsewhere", () => {
  const saved = settleAdd(submitAdd([], 1, "run"), 1, { status: "created", word: word(7, "run") });

  test("a deleted word loses its card", () => {
    expect(changeWord(saved, 7, null)).toEqual([]);
  });

  test("an edited word updates its card", () => {
    expect(changeWord(saved, 7, word(7, "sprint"))[0]).toMatchObject({ status: "created", word: { word: "sprint" } });
  });

  test("other words are left alone", () => {
    expect(changeWord(saved, 8, null)).toEqual(saved);
  });
});
