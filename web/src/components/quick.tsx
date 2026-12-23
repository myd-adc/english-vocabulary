import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { ApiError } from "../api/client";
import { createWord, deleteWord, quickAdd } from "../api/endpoints";
import { useInvalidateWords } from "../api/hooks";
import type { Word } from "../api/types";
import { createAddQueue } from "../lib/addQueue";
import { changeWord, settleAdd } from "../lib/adds";
import type { Add } from "../lib/adds";
import { readDraft, saveDraft } from "../lib/draft";
import { deviceStorage } from "../lib/storage";
import { FALLBACK_TOPIC } from "../lib/words";
import { useConfirm } from "./confirm";

interface QuickContextValue {
  text: string;
  setText: (text: string) => void;
  /** Words sent from the capture field, oldest first. */
  adds: Add[];
  add: (input: string) => void;
  saveManual: (add: Add, translation: string) => Promise<void>;
  remove: (add: Add) => Promise<void>;
  dismiss: (id: number) => void;
  /** Tell the cards that a word was edited, or deleted (null), elsewhere. */
  wordChanged: (wordId: number, word: Word | null) => void;
}

const RETRY_MS = 30_000;
const QuickContext = createContext<QuickContextValue | null>(null);

/**
 * Keeps the capture field, the words being translated and their cards alive on every screen.
 * What is typed or not translated yet is also kept on the device, so it survives closing the app.
 */
export function QuickProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [text, setTextState] = useState(() => readDraft(userId));
  const textRef = useRef(text);
  const invalidate = useInvalidateWords();
  const confirm = useConfirm();

  const setText = useCallback(
    (value: string) => {
      textRef.current = value;
      setTextState(value);
      saveDraft(userId, value);
    },
    [userId],
  );

  const [queue] = useState(() =>
    createAddQueue({
      key: `glossa-adds:${userId}`,
      send: quickAdd,
      storage: deviceStorage(),
      giveBack: (input) => {
        if (textRef.current.trim()) return false;
        setText(input);
        return true;
      },
      onCreated: () => void invalidate(),
    }),
  );
  const adds = useSyncExternalStore(queue.subscribe, queue.adds);
  const setAdds = queue.change;

  useEffect(() => {
    // Nothing is sent while the device knows it is offline: the cards would only flicker.
    const retry = () => {
      if (navigator.onLine && queue.adds().some((a) => a.status === "waiting")) void queue.flush();
    };
    const onVisible = () => document.visibilityState === "visible" && retry();
    queue.start();
    retry();
    const timer = setInterval(retry, RETRY_MS);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      queue.stop();
      clearInterval(timer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [queue]);

  const clearIfStill = (input: string) => {
    if (textRef.current.trim() === input) setText("");
  };

  function add(input: string) {
    queue.add(input); // on the device first, only then out of the field
    clearIfStill(input);
    void queue.flush();
  }

  async function saveManual({ id, input }: Add, translation: string) {
    try {
      const word = await createWord({ word: input, translation, section: FALLBACK_TOPIC });
      setAdds((a) => settleAdd(a, id, { status: "created", word }));
      clearIfStill(input);
      void invalidate();
    } catch (err) {
      const error =
        err instanceof TypeError
          ? "Немає з'єднання."
          : err instanceof ApiError && err.status === 409
            ? "Таке слово вже є."
            : "Не вдалося зберегти.";
      setAdds((a) => a.map((x) => (x.id === id && x.status === "unavailable" ? { ...x, error } : x)));
    }
  }

  async function remove(target: Add) {
    if (!("word" in target)) return;
    const { word, status } = target;
    const text = status === "exists" ? "Прогрес повторення теж зникне." : undefined;
    if (!(await confirm({ title: `Видалити «${word.word}»?`, text, action: "Видалити" }))) return;
    try {
      await deleteWord(word.id);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) {
        const error = "Не вдалося видалити.";
        setAdds((a) => a.map((x) => (x.id === target.id && "word" in x ? { ...x, error } : x)));
        return;
      }
    }
    wordChanged(word.id, null);
    void invalidate();
  }

  const dismiss = (id: number) => setAdds((a) => a.filter((x) => x.id !== id));
  const wordChanged = useCallback((wordId: number, word: Word | null) => setAdds((a) => changeWord(a, wordId, word)), []);

  const value = useMemo(
    () => ({ text, setText, adds, add, saveManual, remove, dismiss, wordChanged }),
    [text, adds], // the functions only use refs and state setters
  );
  return <QuickContext.Provider value={value}>{children}</QuickContext.Provider>;
}

export function useQuick(): QuickContextValue {
  const ctx = useContext(QuickContext);
  if (!ctx) throw new Error("useQuick outside QuickProvider");
  return ctx;
}
