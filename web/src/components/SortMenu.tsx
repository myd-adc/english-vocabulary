import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { cx } from "../lib/cx";
import { SORT_LABELS } from "../lib/sort";
import type { WordSort } from "../lib/sort";
import { Icon } from "./Icon";
import menuStyles from "./Menu.module.css";
import styles from "./SortMenu.module.css";

const OPTIONS = Object.entries(SORT_LABELS) as [WordSort, string][];

interface Props {
  value: WordSort;
  onChange: (value: WordSort) => void;
  /** Edge of the button the menu lines up with. */
  align?: "left" | "right";
}

/** Order of a word list: the current order as a quiet button, the choices in the app's own menu. */
export function SortMenu({ value, onChange, align = "left" }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const items = () => [...(wrapRef.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [])];

  useEffect(() => {
    if (open) items().find((el) => el.ariaChecked === "true")?.focus();
  }, [open]);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === "Escape") close();
    else if (e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const all = items();
      const step = e.key === "ArrowDown" ? 1 : -1;
      all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus();
    }
  }

  return (
    <div className={styles.wrap} ref={wrapRef} onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        aria-label={`Сортування: ${SORT_LABELS[value]}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="sort" size={18} />
        {SORT_LABELS[value]}
      </button>
      {/* Takes the tap beside the menu, so it does not also open the word underneath */}
      {open && <div className={styles.backdrop} onClick={close} />}
      {open && (
        <div className={cx(menuStyles.menu, styles.menu, align === "left" && styles.left)} role="menu" aria-label="Сортування">
          {OPTIONS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="menuitemradio"
              aria-checked={key === value}
              className={cx(menuStyles.item, styles.item)}
              onClick={() => {
                onChange(key);
                close();
              }}
            >
              {label}
              {key === value && <Icon name="check" size={18} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
