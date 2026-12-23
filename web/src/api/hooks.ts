import { useQuery, useQueryClient } from "@tanstack/react-query";
import { readMe } from "../lib/savedMe";
import { getEnglish, getMe, getSections, getWords } from "./endpoints";

export const meKey = ["me"] as const;

/**
 * The signed-in person as the server sees them; 403 `no_access` here means "not on the allowlist".
 * With `userId` it starts from the answer saved on the device and checks it in the background.
 */
export const useMe = (userId?: string) =>
  useQuery({
    queryKey: meKey,
    queryFn: getMe,
    staleTime: 24 * 60 * 60 * 1000,
    initialData: () => (userId ? readMe(userId) : undefined),
    initialDataUpdatedAt: 0,
  });

export const sectionsKey = ["sections"] as const;
export const wordsKey = ["words"] as const;

/** Refreshed when the app comes back to the front: due counts change overnight. */
export const useSections = () =>
  useQuery({ queryKey: sectionsKey, queryFn: getSections, refetchOnWindowFocus: true });

export const useWords = (section: string, q: string, enabled = true) =>
  useQuery({
    queryKey: [...wordsKey, { section, q }],
    queryFn: () => getWords({ section: section ? [section] : undefined, q }),
    enabled,
  });

/** English words for `text`; asks only once it is set. */
export const useEnglish = (text: string) =>
  useQuery({ queryKey: ["english", text], queryFn: () => getEnglish(text), enabled: text !== "", staleTime: Infinity });

/** After any change to words: refetch tiles, counts and whatever list is on screen. */
export function useInvalidateWords() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: sectionsKey }),
      qc.invalidateQueries({ queryKey: wordsKey }),
    ]);
}
