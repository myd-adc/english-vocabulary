import type { Word, WordFields } from "../api/types";
import { meanings } from "./words";

/**
 * Only the fields that differ from the saved word. When the translation changes and the main
 * meaning was not touched, the server clears the main meaning; it is kept (sent along) if the
 * new translation still contains it.
 */
export function wordChanges(saved: Word, edited: { [K in keyof WordFields]: WordFields[K] | null }) {
  const keys = Object.keys(edited) as (keyof WordFields)[];
  const changes: Partial<Record<keyof WordFields, string | null>> = {};
  for (const key of keys) if ((saved[key] || null) !== edited[key]) changes[key] = edited[key];

  const main = edited.main_translation;
  if (changes.translation && main && !("main_translation" in changes)) {
    const present = meanings(changes.translation);
    if (meanings(main).every((m) => present.includes(m))) changes.main_translation = main;
  }
  return changes as { [K in keyof WordFields]?: WordFields[K] };
}
