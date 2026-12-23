import type { ReactNode } from "react";
import { cx } from "../lib/cx";
import { markerFor } from "../lib/marker";
import styles from "./TopicChips.module.css";

interface Props {
  topics: string[];
  value: string;
  onPick: (topic: string) => void;
  label: string;
  className?: string;
  /** Chips before the topics. */
  children?: ReactNode;
}

/** One scrolling row of topics; the chosen one is solid ink. */
export function TopicChips({ topics, value, onPick, label, className, children }: Props) {
  return (
    <div className={cx(styles.chips, className)} role="group" aria-label={label}>
      {children}
      {topics.map((t) => (
        <Chip key={t} on={value === t} onClick={() => onPick(t)}>
          <span className={styles.dot} style={{ background: `var(--mk-${markerFor(t)})` }} aria-hidden="true" />
          {t}
        </Chip>
      ))}
    </div>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={cx(styles.chip, on && styles.on)} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}
