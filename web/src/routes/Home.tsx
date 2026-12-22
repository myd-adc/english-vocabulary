import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useSections, useWords } from "../api/hooks";
import { IconButton } from "../components/Button";
import { Centered } from "../components/Centered";
import { useEditSheet } from "../components/EditSheet";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { Lookup } from "../components/Lookup";
import { LoadError } from "../components/LoadError";
import { Mark } from "../components/Mark";
import { Menu } from "../components/Menu";
import { Page } from "../components/Page";
import { useQuick } from "../components/quick";
import { QuickAdd } from "../components/QuickAdd";
import { Skeleton } from "../components/Skeleton";
import { SortSelect } from "../components/SortSelect";
import { WordRow } from "../components/WordRow";
import { cx } from "../lib/cx";
import { isUkrainian } from "../lib/lookup";
import { markerFor } from "../lib/marker";
import { pluralWords } from "../lib/plural";
import { useSort } from "../lib/settings";
import { sortWords } from "../lib/sort";
import styles from "./Home.module.css";

const SHOWN = 40;

export function Home() {
  const navigate = useNavigate();
  const openEdit = useEditSheet();
  const [note, setNote] = useState("");
  const [topic, setTopic] = useState("");
  const lookup = useQuick().text.trim();
  const looking = isUkrainian(lookup);
  const [asked, setAsked] = useState("");
  const sectionsQuery = useSections();
  const sections = sectionsQuery.data ?? [];
  const total = sections.reduce((sum, s) => sum + s.words, 0);
  const wordsQuery = useWords(topic, "");
  const { data, isPending } = wordsQuery;
  const words = data?.words ?? [];

  // The backfill note disappears by itself.
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(""), 6000);
    return () => clearTimeout(t);
  }, [note]);

  // A topic that disappeared (renamed, merged) falls back to everything.
  const topicGone = topic !== "" && sections.length > 0 && !sections.some((s) => s.name === topic);
  useEffect(() => {
    if (topicGone) setTopic("");
  }, [topicGone]);

  // Topics, count and words arrive together: one skeleton until both have loaded, then everything at once.
  const loading = isPending || sectionsQuery.isPending;
  const [sort, setSort] = useSort();
  const shown = sortWords(words, sort).slice(0, SHOWN);
  // Data loaded earlier stays on screen when a later refresh fails.
  const failed = !loading && (!data || !sectionsQuery.data);
  const retry = () => {
    if (!data) void wordsQuery.refetch();
    if (!sectionsQuery.data) void sectionsQuery.refetch();
  };
  const empty = !loading && !failed && total === 0 && sections.length === 0 && words.length === 0;

  return (
    <Page>
      <Header title="Glossa" home>
        {!loading && total > 0 && <span className={styles.count}>{pluralWords(total)}</span>}
        {!loading && total > 0 && (
          // Drawn at once: iOS opens the keyboard only for a focus made during the tap itself.
          <IconButton
            className={styles.search}
            aria-label="Пошук у словнику"
            onClick={() => navigate("/topic", { state: { search: true }, flushSync: true })}
          >
            <Icon name="search" size={24} />
          </IconButton>
        )}
        <Menu onNote={setNote} />
      </Header>
      <main className={styles.main}>
        <QuickAdd onLookup={setAsked} />
        {looking && <Lookup text={lookup} asked={asked} onAsk={setAsked} />}
        <p className={styles.note} role="status" hidden={!note}>
          {note}
        </p>
        {!looking && loading && <Skeleton kind="chips" />}
        {!looking && !loading && sections.length > 0 && (
          <div className={styles.chips} role="group" aria-label="Теми">
            <button type="button" className={cx(styles.chip, topic === "" && styles.on)} aria-pressed={topic === ""} onClick={() => setTopic("")}>
              Усі
            </button>
            {sections.map((s) => (
              <button
                key={s.name}
                type="button"
                className={cx(styles.chip, topic === s.name && styles.on)}
                aria-pressed={topic === s.name}
                onClick={() => setTopic(s.name)}
              >
                <span className={styles.dot} style={{ background: `var(--mk-${markerFor(s.name)})` }} aria-hidden="true" />
                {s.name}
              </button>
            ))}
          </div>
        )}
        {!looking && !loading && words.length > 1 && (
          <div className={styles.sort}>
            <SortSelect value={sort} onChange={setSort} />
          </div>
        )}
        <section className={cx(styles.list, !loading && styles.ready)} aria-label="Слова" aria-busy={loading} hidden={looking}>
          {loading && <Skeleton kind="row" count={6} />}
          {failed && <LoadError onRetry={retry} />}
          {!loading &&
            shown.map((w) => <WordRow key={w.id} word={w} onEdit={(word) => openEdit(word)} />)}
          {words.length > SHOWN && (
            <button
              type="button"
              className={styles.more}
              onClick={() => navigate(topic ? `/topic/${encodeURIComponent(topic)}` : "/topic")}
            >
              Усі слова: {words.length}
            </button>
          )}
          {empty && (
            <Centered className={styles.empty}>
              <h2>
                Тут з'явиться ваш <Mark ink="yellow">словник</Mark>
              </h2>
              <p>Напишіть слово, яке щойно зустріли, у поле вгорі. Переклад і тема з'являться самі.</p>
            </Centered>
          )}
          {!loading && !failed && !empty && words.length === 0 && (
            <Centered className={styles.empty}>
              <p>У цій темі слів немає.</p>
            </Centered>
          )}
        </section>
      </main>
    </Page>
  );
}
