import type { Word } from "../api/types";

export type WordSort = "new" | "old" | "abc" | "hard";

export const SORT_LABELS: Record<WordSort, string> = {
  new: "Спершу нові",
  old: "Спершу старі",
  abc: "За абеткою",
  hard: "Спершу складні",
};

const age = (a: Word, b: Word) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id;
const lapses = (w: Word) => w.lapses + w.reverse_lapses;
const ease = (w: Word) => Math.min(w.ease_factor, w.reverse_ease_factor);

const COMPARE: Record<WordSort, (a: Word, b: Word) => number> = {
  new: (a, b) => age(b, a),
  old: age,
  abc: (a, b) => a.word.localeCompare(b.word, "en", { sensitivity: "base" }) || age(b, a),
  // Forgotten most often, then the lowest ease from the review schedule.
  hard: (a, b) => lapses(b) - lapses(a) || ease(a) - ease(b) || age(b, a),
};

export const sortWords = (words: readonly Word[], by: WordSort): Word[] => [...words].sort(COMPARE[by]);
