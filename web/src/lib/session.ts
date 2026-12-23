import type { Direction, Section } from "../api/types";
import { SESSION_SIZE } from "./deck";
import { pluralWords } from "./plural";
import type { Activity } from "./settings";

/** Words waiting in these topics: due ones for cards, all of them for the quiz. */
export function sessionSize(topics: Section[], activity: Activity, direction: Direction): number {
  return topics.reduce(
    (sum, t) => sum + (activity === "quiz" ? t.words : direction === "reverse" ? t.due_reverse : t.due),
    0,
  );
}

export function startLabel(topics: Section[], activity: Activity, direction: Direction): string {
  if (!topics.length) return "Почати";
  const size = sessionSize(topics, activity, direction);
  const portion = activity === "quiz" ? size : Math.min(size, SESSION_SIZE);
  return size ? `Почати: ${pluralWords(portion)}` : "На сьогодні слів немає";
}
