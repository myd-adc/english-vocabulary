import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ApiError } from "../api/client";
import { createWord, deleteWord, quickAdd } from "../api/endpoints";
import { useInvalidateWords } from "../api/hooks";
import type { Word } from "../api/types";
import { changeWord, settleAdd, submitAdd } from "../lib/adds";
import type { Add, AddOutcome } from "../lib/adds";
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

const QuickContext = createContext<QuickContextValue | null>(null);

/** Keeps the capture field, the words being translated and their cards alive on every screen. */
export function QuickProvider({ children }: { children: ReactNode }) {
  const [text, setTextState] = useState("");
  const [adds, setAdds] = useState<Add[]>([]);
  const textRef = useRef("");
  const nextId = useRef(1);
  // One word at a time: each translation sees the topics the previous one created.
  const queue = useRef(Promise.resolve());
  const invalidate = useInvalidateWords();
  const confirm = useConfirm();

  const setText = useCallback((value: string) => {
    textRef.current = value;
    setTextState(value);
  }, []);

  const clearIfStill = (input: string) => {
    if (textRef.current.trim() === input) setText("");
  };

  async function translate(id: number, input: string) {
    let outcome: AddOutcome;
    try {
      const r = await quickAdd(input);
      if ((r.status === "created" || r.status === "exists") && r.word) outcome = { status: r.status, word: r.word };
      else outcome = { status: r.status === "not_english" ? "not_english" : "unavailable" };
    } catch {
      outcome = { status: "error" };
    }
    const failed = !("word" in outcome);
    // Give a failed word back for correction, unless the next one is already being typed.
    const restored = failed && !textRef.current.trim();
    if (restored) setText(input);
    setAdds((a) => settleAdd(a, id, outcome, restored));
    if (outcome.status === "created") void invalidate();
  }

  function add(input: string) {
    const id = nextId.current++;
    setAdds((a) => submitAdd(a, id, input));
    clearIfStill(input);
    queue.current = queue.current.then(() => translate(id, input));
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
