import { SORT_LABELS } from "../lib/sort";
import type { WordSort } from "../lib/sort";
import { Icon } from "./Icon";
import styles from "./SortSelect.module.css";

/** Order of a word list. A native select, so phones show their own picker. */
export function SortSelect({ value, onChange }: { value: WordSort; onChange: (value: WordSort) => void }) {
  return (
    <label className={styles.sort}>
      <Icon name="sort" size={18} />
      <select className={styles.select} aria-label="Сортування" value={value} onChange={(e) => onChange(e.target.value as WordSort)}>
        {Object.entries(SORT_LABELS).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
