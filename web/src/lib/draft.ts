import { isUkrainian } from "./lookup";
import { deviceStorage } from "./storage";

const key = (userId: string) => `glossa-draft:${userId}`;

/** What was typed into the capture field and not added yet. */
export function readDraft(userId: string): string {
  try {
    return deviceStorage().getItem(key(userId)) ?? "";
  } catch {
    return "";
  }
}

/** Ukrainian text is a search, not a word to keep: the app would open on old results. */
export function saveDraft(userId: string, text: string) {
  try {
    if (text.trim() && !isUkrainian(text)) deviceStorage().setItem(key(userId), text);
    else deviceStorage().removeItem(key(userId));
  } catch {
    // session only
  }
}
