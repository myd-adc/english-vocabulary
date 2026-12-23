import type { Word } from "../api/types";

/** How adding one word ended. */
export type AddOutcome =
  | { status: "error" }
  | { status: "not_english" }
  | { status: "unavailable"; error?: string }
  | { status: "created" | "exists"; word: Word; error?: string };

/**
 * One word sent from the capture field, with its own card.
 * `waiting`: no connection yet, it will be sent later.
 * `stuck`: it failed and is not in the field any more, so the card is its only trace.
 * `late`: it has waited for a connection, so its answer comes long after it was typed.
 */
export type Add = { id: number; input: string; stuck?: boolean; late?: boolean } & (
  | { status: "pending" | "waiting" }
  | AddOutcome
);

/** A new word: cards of finished words make room, unfinished and stuck ones stay. */
export function submitAdd(adds: Add[], id: number, input: string): Add[] {
  const same = (a: Add) => a.input.toLowerCase() === input.toLowerCase();
  const kept = adds.filter((a) => a.status === "pending" || ((a.stuck || a.status === "waiting") && !same(a)));
  return [...kept, { id, input, status: "pending" }];
}

/** `restored`: a failed word went back to the capture field. */
export function settleAdd(adds: Add[], id: number, outcome: AddOutcome, restored = false): Add[] {
  const saved = outcome.status === "created" || outcome.status === "exists";
  if (saved && adds.at(-1)?.id !== id) return adds.filter((a) => a.id !== id);
  return adds.map((a) => (a.id === id ? { id, input: a.input, stuck: !saved && !restored, ...outcome } : a));
}

/** The word was edited, or deleted (null), somewhere else in the app. */
export function changeWord(adds: Add[], wordId: number, word: Word | null): Add[] {
  return adds.flatMap((a) => {
    if (!("word" in a) || a.word.id !== wordId) return [a];
    return word ? [{ ...a, word, error: undefined }] : [];
  });
}
