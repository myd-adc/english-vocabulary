import { useState } from "react";
import type { FormEvent } from "react";
import type { Word } from "../api/types";
import type { Add } from "../lib/adds";
import { explanation, useExplainLang } from "../lib/explain";
import { markerFor } from "../lib/marker";
import { FALLBACK_TOPIC } from "../lib/words";
import { Button, IconButton } from "./Button";
import { ErrorMsg } from "./ErrorMsg";
import { ExampleBlock } from "./ExampleBlock";
import { Icon } from "./Icon";
import { Mark } from "./Mark";
import { useEditSheet } from "./EditSheet";
import { useQuick } from "./quick";
import styles from "./QuickResult.module.css";

/** One dictionary entry, or the state of an add in progress. */
export function QuickResult({ add }: { add: Add }) {
  const { dismiss } = useQuick();
  return (
    <section className={styles.result}>
      <Body add={add} />
      {add.status !== "pending" && (
        <IconButton className={styles.close} aria-label="Прибрати" onClick={() => dismiss(add.id)}>
          <Icon name="close" size={20} />
        </IconButton>
      )}
    </section>
  );
}

function Body({ add }: { add: Add }) {
  const { lang: explainLang } = useExplainLang();
  const openEdit = useEditSheet();
  const quick = useQuick();
  switch (add.status) {
    case "pending":
      return (
        <>
          <PlainWord>{add.input}</PlainWord>
          <p className={`${styles.status} ${styles.pending}`}>Перекладаю…</p>
        </>
      );
    case "waiting":
      return (
        <>
          <PlainWord>{add.input}</PlainWord>
          <p className={styles.note}>
            {navigator.onLine ? "Сервер поки не відповідає. Перекладу пізніше." : "Перекладу, коли буде зв'язок."}
          </p>
        </>
      );
    case "error":
      return (
        <>
          {add.stuck && <PlainWord>{add.input}</PlainWord>}
          <ErrorMsg offlineAware>Не вдалося додати слово.</ErrorMsg>
          {add.stuck && (
            <div className={styles.actions}>
              <Button variant="edit" onClick={() => quick.add(add.input)}>
                Спробувати ще раз
              </Button>
            </div>
          )}
        </>
      );
    case "not_english":
      return (
        <>
          {add.stuck && <PlainWord>{add.input}</PlainWord>}
          <p className={styles.note}>Це не схоже на англійське слово.</p>
        </>
      );
    case "unavailable":
      return (
        <>
          {add.stuck && <PlainWord>{add.input}</PlainWord>}
          <p className={styles.note}>Переклад зараз недоступний. Введіть переклад вручну.</p>
          <ManualForm onSave={(translation) => quick.saveManual(add, translation)} />
          {add.error && <ErrorMsg>{add.error}</ErrorMsg>}
        </>
      );
    default: {
      const { word, input, status } = add;
      const topic = word.section || FALLBACK_TOPIC;
      const explain = explanation(word, explainLang);
      return (
        <>
          <h3 className={styles.word}>
            <Mark topic={word.section} drawKey={status === "created" ? word.id : undefined} lang="en">
              {word.word}
            </Mark>
          </h3>
          {word.transcription && <p className={styles.ipa}>{word.transcription}</p>}
          <Parts word={word} />
          {explain && (
            <p className={styles.definition} lang={explain.lang}>
              {explain.text}
            </p>
          )}
          {word.example && (
            <div className={styles.example}>
              <ExampleBlock card={word} />
            </div>
          )}
          {input.toLowerCase() !== word.word.toLowerCase() && (
            <p className={styles.note}>{`Ви ввели «${input}» → збережено «${word.word}»`}</p>
          )}
          <div className={styles.meta}>
            <button
              type="button"
              className={styles.chip}
              aria-label={`Тема: ${topic}. Змінити тему`}
              onClick={() => openEdit(word, { focus: "section" })}
            >
              <span className={styles.dot} style={{ background: `var(--mk-${markerFor(topic)})` }} aria-hidden="true" />
              {topic}
            </button>
            <span className={styles.status}>{status === "exists" ? "Уже є у словнику" : "Збережено"}</span>
          </div>
          <div className={styles.actions}>
            <Button variant="edit" onClick={() => openEdit(word)}>
              Змінити
            </Button>
            <Button variant="delete" onClick={() => void quick.remove(add)}>
              Видалити
            </Button>
          </div>
          {add.error && <ErrorMsg>{add.error}</ErrorMsg>}
        </>
      );
    }
  }
}

/** The typed word before (or without) an entry: a grey swipe. */
function PlainWord({ children }: { children: string }) {
  return (
    <h3 className={styles.word}>
      <Mark ink="zinc" lang="en">
        {children}
      </Mark>
    </h3>
  );
}

function ManualForm({ onSave }: { onSave: (translation: string) => Promise<void> }) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim() || busy) return;
    setBusy(true);
    await onSave(draft.trim());
    setBusy(false);
  }

  return (
    <form
      className={styles.manualForm}
      noValidate
      onSubmit={submit}
    >
      <input
        type="text"
        className={styles.manualInput}
        placeholder="Переклад"
        aria-label="Переклад"
        autoComplete="off"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <Button type="submit" className={styles.save} disabled={busy}>
        Зберегти
      </Button>
    </form>
  );
}

// "дієслово: бігти, керувати" lines -> a pos label and meanings, the main one in bold
function Parts({ word }: { word: Word }) {
  const main = (word.main_translation || "").trim().toLowerCase();
  const lines = (word.translation || "").split("\n").filter(Boolean);
  return (
    <div className={styles.parts}>
      {lines.map((line, n) => {
        const i = line.indexOf(":");
        const items = (i > 0 ? line.slice(i + 1) : line)
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean);
        const hasMain = !!main && items.some((m) => m.toLowerCase() === main);
        return (
          <div key={n} className={i > 0 ? styles.part : `${styles.part} ${styles.partBare}`}>
            {i > 0 && <span className={styles.partPos}>{line.slice(0, i).trim()}</span>}
            <span className={hasMain ? `${styles.partMeanings} ${styles.hasMain}` : styles.partMeanings}>
              {items.map((m, k) => (
                <span key={k}>
                  {k > 0 && ", "}
                  {m.toLowerCase() === main ? <strong>{m}</strong> : m}
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}
