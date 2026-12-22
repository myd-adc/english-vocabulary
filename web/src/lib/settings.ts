import { useState } from "react";
import type { Direction } from "../api/types";
import { SORT_LABELS } from "./sort";
import type { WordSort } from "./sort";

export type Activity = "cards" | "quiz";

const DIR_KEY = "lexi_dir";
const ACTIVITY_KEY = "lexi_activity";
const SORT_KEY = "lexi_sort";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // session only
  }
}

export const readDirection = (): Direction => (read(DIR_KEY) === "reverse" ? "reverse" : "forward");
export const readActivity = (): Activity => (read(ACTIVITY_KEY) === "quiz" ? "quiz" : "cards");

const readSort = (): WordSort => {
  const saved = read(SORT_KEY);
  return saved && Object.hasOwn(SORT_LABELS, saved) ? (saved as WordSort) : "new";
};

export function useSort() {
  const [value, set] = useState(readSort);
  return [
    value,
    (v: WordSort) => {
      write(SORT_KEY, v);
      set(v);
    },
  ] as const;
}

export function useDirection() {
  const [value, set] = useState(readDirection);
  return [
    value,
    (v: Direction) => {
      write(DIR_KEY, v);
      set(v);
    },
  ] as const;
}

export function useActivity() {
  const [value, set] = useState(readActivity);
  return [
    value,
    (v: Activity) => {
      write(ACTIVITY_KEY, v);
      set(v);
    },
  ] as const;
}
