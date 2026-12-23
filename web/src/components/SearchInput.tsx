import { useRef } from "react";
import { IconButton } from "./Button";
import { Icon } from "./Icon";
import styles from "./SearchInput.module.css";
import { TextInput } from "./TextInput";

/** Search field with its own clear button. */
export function SearchInput({ value, onChange, autoFocus }: { value: string; onChange: (value: string) => void; autoFocus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className={styles.search}>
      <TextInput
        ref={ref}
        type="search"
        className={styles.input}
        autoFocus={autoFocus}
        placeholder="Пошук"
        aria-label="Пошук"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <IconButton
          className={styles.clear}
          aria-label="Очистити пошук"
          onClick={() => {
            onChange("");
            ref.current?.focus();
          }}
        >
          <Icon name="close" size={20} />
        </IconButton>
      )}
    </div>
  );
}
