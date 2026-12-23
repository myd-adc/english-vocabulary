import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { leaveSheet } from "../lib/sheetHistory";
import { Button } from "./Button";
import { Sheet, SheetHint, SheetTitle } from "./Sheet";
import sheetStyles from "./Sheet.module.css";

interface Question {
  title: string;
  text?: string;
  /** Label of the button that goes ahead. */
  action: string;
}

type Ask = (question: Question) => Promise<boolean>;
const ConfirmContext = createContext<Ask | null>(null);

/** Asks before something that cannot be undone; resolves to false when cancelled or closed. */
export function useConfirm(): Ask {
  const ask = useContext(ConfirmContext);
  if (!ask) throw new Error("useConfirm outside ConfirmProvider");
  return ask;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState<Question>({ title: "", action: "" }); // stays while the sheet slides out
  const resolver = useRef<((yes: boolean) => void) | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cameFrom = useRef<Element | null>(null);

  const ask = useCallback<Ask>((q) => {
    resolver.current?.(false);
    cameFrom.current = document.activeElement;
    setQuestion(q);
    setOpen(true);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  // The safe answer has the focus.
  useEffect(() => {
    if (open) cancelRef.current?.focus();
    else if (cameFrom.current instanceof HTMLElement) cameFrom.current.focus({ preventScroll: true });
  }, [open]);

  const answer = useCallback((yes: boolean) => {
    const resolve = resolver.current;
    resolver.current = null; // a second tap, or the back step below, changes nothing
    if (!resolve) return setOpen(false);
    // The sheet's history step must be gone before the caller closes a sheet underneath.
    void leaveSheet().then(() => {
      setOpen(false);
      resolve(yes);
    });
  }, []);
  const cancel = useCallback(() => {
    // Also called once "back" has already removed the step, so there is none to leave.
    resolver.current?.(false);
    resolver.current = null;
    setOpen(false);
  }, []);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Sheet open={open} onClose={cancel} titleId="confirm-title" role="alertdialog">
        <SheetTitle id="confirm-title">{question.title}</SheetTitle>
        {question.text && <SheetHint>{question.text}</SheetHint>}
        <div className={sheetStyles.actions}>
          <button ref={cancelRef} type="button" className={sheetStyles.cancel} onClick={() => answer(false)}>
            Скасувати
          </button>
          <Button variant="delete" className={sheetStyles.danger} onClick={() => answer(true)}>
            {question.action}
          </Button>
        </div>
      </Sheet>
    </ConfirmContext.Provider>
  );
}
