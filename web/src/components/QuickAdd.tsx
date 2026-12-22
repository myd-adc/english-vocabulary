import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { cx } from "../lib/cx";
import { isUkrainian } from "../lib/lookup";
import { Icon } from "./Icon";
import { useQuick } from "./quick";
import { QuickResult } from "./QuickResult";
import styles from "./QuickAdd.module.css";

const PLACEHOLDER = "Слово EN або UA";

/** Add-a-word input (Ukrainian goes to `onLookup` instead) with a card for each word below it. Never waits: the next word can be typed at once. */
export function QuickAdd({ onLookup }: { onLookup: (text: string) => void }) {
  const { text, setText, adds, add } = useQuick();
  const [empty, setEmpty] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const looking = isUkrainian(text);

  function submit(e: FormEvent) {
    e.preventDefault();
    const word = text.trim();
    if (isUkrainian(word)) return onLookup(word);
    if (word) return add(word);
    // Empty field: say so instead of silently ignoring the tap.
    setEmpty(true);
    inputRef.current?.focus();
  }

  return (
    <div className={styles.quick}>
      <form className={cx(styles.form, empty && styles.formEmpty)} noValidate onSubmit={submit}>
        <input
          ref={inputRef}
          type="text"
          className={styles.input}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setEmpty(false);
          }}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          enterKeyHint="done"
          placeholder={empty ? "Спершу введіть слово" : PLACEHOLDER}
          aria-label="Слово англійською або українською"
        />
        <button type="submit" className={styles.add} aria-label={looking ? "Знайти англійською" : "Додати"}>
          <Icon name={looking ? "search" : "plus"} size={24} />
        </button>
      </form>
      <div className={styles.results} aria-live="polite">
        {[...adds].reverse().map((a) => (
          <QuickResult key={a.id} add={a} />
        ))}
      </div>
    </div>
  );
}
