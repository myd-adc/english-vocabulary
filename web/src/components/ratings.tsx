import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { reviewWord } from "../api/endpoints";
import { sectionsKey } from "../api/hooks";
import { createRatingQueue } from "../lib/ratings";
import type { RatingQueue } from "../lib/ratings";

const RETRY_MS = 30_000;
const RatingsContext = createContext<RatingQueue | null>(null);

/** Saves review ratings in the background and retries the ones that failed, even after a restart. */
export function RatingsProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [queue] = useState(() => createRatingQueue(`glossa-ratings:${userId}`, reviewWord, deviceStorage()));
  const qc = useQueryClient();

  useEffect(() => {
    const retry = () => {
      if (!queue.pending().length) return;
      void queue.flush().then(() => {
        if (!queue.pending().length) void qc.invalidateQueries({ queryKey: sectionsKey }); // due counts
      });
    };
    const onVisible = () => document.visibilityState === "visible" && retry();
    retry();
    const timer = setInterval(retry, RETRY_MS);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [queue, qc]);

  return <RatingsContext.Provider value={queue}>{children}</RatingsContext.Provider>;
}

/** Reading `localStorage` itself throws when the browser blocks it. */
function deviceStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
}

export function useRatings(): RatingQueue {
  const queue = useContext(RatingsContext);
  if (!queue) throw new Error("useRatings outside RatingsProvider");
  return queue;
}

export const useUnsavedRatings = () => {
  const queue = useRatings();
  return useSyncExternalStore(queue.subscribe, queue.unsaved);
};
