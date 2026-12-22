import { useEffect, useState } from "react";
import { useEnglish, useWords } from "../api/hooks";
import type { EnglishOption } from "../api/types";
import { Button } from "./Button";
import { useEditSheet } from "./EditSheet";
import { ErrorMsg } from "./ErrorMsg";
import { Icon } from "./Icon";
import { useQuick } from "./quick";
import { SectionTitle } from "./SectionTitle";
import { WordRow } from "./WordRow";
import styles from "./Lookup.module.css";

const SHOWN = 10;

interface Props {
  /** Ukrainian text in the capture field. */
  text: string;
  /** The text English words were asked for. */
  asked: string;
  onAsk: (text: string) => void;
}

/** Ukrainian in the capture field: matching words of the dictionary at once, new English ones on request. */
export function Lookup({ text, asked, onAsk }: Props) {
  const openEdit = useEditSheet();
  const [q, setQ] = useState(""); // set after a pause, so the first letter alone is not searched
  useEffect(() => {
    const t = setTimeout(() => setQ(text), 250);
    return () => clearTimeout(t);
  }, [text]);
  const own = useWords("", q, q !== "");
  // An empty search is the whole dictionary, which the home screen has already loaded: not a result.
  const found = q === "" ? undefined : own.data?.words;
  const words = found ?? [];

  return (
    <div className={styles.lookup}>
      <section aria-labelledby="own-title">
        <SectionTitle id="own-title" className={styles.title}>
          У вашому словнику
        </SectionTitle>
        <p className={styles.note} role="status">
          {q === "" || own.isPending ? "Шукаю…" : found ? (words.length ? "" : "Такого слова ще немає.") : "Не вдалося пошукати."}
        </p>
        {words.slice(0, SHOWN).map((w) => (
          <WordRow key={w.id} word={w} onEdit={(word) => openEdit(word)} />
        ))}
        {words.length > SHOWN && <p className={styles.note}>Ще збігів: {words.length - SHOWN}. Уточніть слово.</p>}
      </section>
      {asked === text ? (
        <English text={text} />
      ) : (
        <Button variant="secondary" className={styles.ask} onClick={() => onAsk(text)}>
          Знайти англійською
        </Button>
      )}
    </div>
  );
}

function English({ text }: { text: string }) {
  const { data, isFetching, refetch } = useEnglish(text);
  const quick = useQuick();

  function add({ word }: EnglishOption) {
    quick.setText(""); // back to the list, where the new word's card appears
    quick.add(word);
  }

  return (
    <section aria-labelledby="english-title">
      <SectionTitle id="english-title" className={styles.title}>
        Англійською
      </SectionTitle>
      <p className={styles.note} role="status">
        {isFetching ? "Шукаю…" : data && !data.length ? "Не знайшов відповідника." : ""}
      </p>
      {!isFetching && !data && (
        <div className={styles.failed}>
          <ErrorMsg offlineAware>Переклад зараз недоступний.</ErrorMsg>
          <Button variant="edit" onClick={() => void refetch()}>
            Спробувати ще раз
          </Button>
        </div>
      )}
      {data?.map((o) => (
        <button key={o.word} type="button" className={styles.option} aria-label={`Додати ${o.word}`} onClick={() => add(o)}>
          <span className={styles.text}>
            <span className={styles.word} lang="en">
              {o.word}
            </span>
            {o.note && <span className={styles.gloss}>{o.note}</span>}
          </span>
          <Icon name="plus" size={24} />
        </button>
      ))}
    </section>
  );
}
