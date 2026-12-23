import type { Rating } from "../lib/ratings";
import { qs, request } from "./client";
import type {
  BackfillResult,
  Direction,
  EnglishOption,
  ExplainLang,
  Me,
  QuickAddResult,
  Section,
  Word,
  WordCreate,
  WordList,
  WordUpdate,
} from "./types";

export const getMe = () => request<Me>("/me");

export const updateMe = (body: Pick<Me, "explain_lang">) => request<Me>("/me", { method: "PATCH", body });

export interface ConnectDetails {
  client_name: string | null;
  redirect_host: string;
}

/** Who is asking for access to the dictionary. */
export const getConnectDetails = (requestId: string) =>
  request<ConnectDetails>(`/connect/${encodeURIComponent(requestId)}`);

/** Finishes a Claude connector authorization for the signed-in person; returns where to send the browser. */
export const connectClaude = (requestId: string) =>
  request<{ redirect_url: string }>("/connect", { method: "POST", body: { request: requestId } });

export const getSections = () => request<Section[]>("/sections");

export const getWords = (params: { section?: string[]; q?: string; limit?: number }) =>
  request<WordList>(`/vocabulary${qs({ limit: 1000, ...params })}`);

export const getDue = (direction: Direction, section: string[]) =>
  request<Word[]>(`/vocabulary/due${qs({ direction, section })}`);

export const quickAdd = (text: string) =>
  request<QuickAddResult>("/vocabulary/quick", { method: "POST", body: { text }, timeoutMs: 90_000 }); // a sleeping server needs about a minute

/** English words for a Ukrainian one; saves nothing. */
export const getEnglish = (text: string) =>
  request<EnglishOption[]>("/vocabulary/english", { method: "POST", body: { text }, timeoutMs: 30_000 });

export const createWord = (body: WordCreate) => request<Word>("/vocabulary", { method: "POST", body });

export const updateWord = (id: number, body: WordUpdate) =>
  request<Word>(`/vocabulary/${id}`, { method: "PATCH", body });

/** Writes the explanation in `lang` with the LLM, saves it and returns the updated word. */
export const defineWord = (id: number, lang: ExplainLang) =>
  request<Word>(`/vocabulary/${id}/define?lang=${lang}`, { method: "POST" });

export const deleteWord = (id: number) => request<void>(`/vocabulary/${id}`, { method: "DELETE" });

export const reviewWord = ({ id, quality, direction, due }: Rating) =>
  request<Word>(`/vocabulary/${id}/review?direction=${direction}`, {
    method: "PATCH",
    body: { quality, due },
    timeoutMs: 15_000,
  });

export const renameTopic = (name: string, next: string) =>
  request<{ updated: number }>(`/topics/${encodeURIComponent(name)}`, { method: "PATCH", body: { name: next } });

export const backfillTopics = () => request<BackfillResult>("/topics/backfill", { method: "POST" });
