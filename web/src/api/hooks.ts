import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getMe, getSections, getWords } from "./endpoints";

export const meKey = ["me"] as const;

/** The signed-in person as the server sees them; 403 `no_access` here means "not on the allowlist". */
export const useMe = () => useQuery({ queryKey: meKey, queryFn: getMe, staleTime: Infinity });

export const sectionsKey = ["sections"] as const;
export const wordsKey = ["words"] as const;

/** Refreshed when the app comes back to the front: due counts change overnight. */
export const useSections = () =>
  useQuery({ queryKey: sectionsKey, queryFn: getSections, refetchOnWindowFocus: true });

export const useWords = (section: string, q: string) =>
  useQuery({
    queryKey: [...wordsKey, { section, q }],
    queryFn: () => getWords({ section: section ? [section] : undefined, q }),
  });

/** After any change to words: refetch tiles, counts and whatever list is on screen. */
export function useInvalidateWords() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: sectionsKey }),
      qc.invalidateQueries({ queryKey: wordsKey }),
    ]);
}
