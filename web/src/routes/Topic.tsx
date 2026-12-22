import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useWords } from "../api/hooks";
import { Button, IconButton } from "../components/Button";
import { Centered } from "../components/Centered";
import { useEditSheet } from "../components/EditSheet";
import { Header } from "../components/Header";
import { Icon } from "../components/Icon";
import { LoadError } from "../components/LoadError";
import { Page } from "../components/Page";
import { RenameSheet } from "../components/RenameSheet";
import { Skeleton } from "../components/Skeleton";
import { SortSelect } from "../components/SortSelect";
import { TextInput } from "../components/TextInput";
import { WordRow } from "../components/WordRow";
import { pluralWords } from "../lib/plural";
import { useSort } from "../lib/settings";
import { sortWords } from "../lib/sort";
import { FALLBACK_TOPIC } from "../lib/words";
import styles from "./Topic.module.css";

/** /topic/:name — words of one topic; /topic — all words. */
export function TopicRoute() {
  const { name = "" } = useParams();
  // A new topic starts with a clean search box and sheet.
  return <Topic key={name} name={name} />;
}

function Topic({ name }: { name: string }) {
  const navigate = useNavigate();
  const openEdit = useEditSheet();
  const isAll = !name;
  // Opened with the search button on the home screen: ready to type, and back leads home.
  const fromSearch = Boolean((useLocation().state as { search?: boolean } | null)?.search);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [renaming, setRenaming] = useState(false);
  const { data, isPending, refetch } = useWords(name, q);
  const [sort, setSort] = useSort();
  const words = sortWords(data?.words ?? [], sort);

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  return (
    <Page>
      <Header title={isAll ? "Усі слова" : name} back={fromSearch ? "/" : "/topics"}>
        <IconButton aria-label="Додати слово" onClick={() => openEdit(null, { defaultSection: name })}>
          <Icon name="plus" size={26} />
        </IconButton>
      </Header>
      <main className={styles.main}>
        {!isAll && (
          <div className={styles.actions}>
            <Button onClick={() => navigate(`/review?section=${encodeURIComponent(name)}`)}>Повторити тему</Button>
            {name !== FALLBACK_TOPIC && (
              <Button variant="secondary" onClick={() => setRenaming(true)}>
                Перейменувати
              </Button>
            )}
          </div>
        )}
        <TextInput
          type="search"
          autoFocus={fromSearch}
          placeholder="Пошук"
          aria-label="Пошук"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className={styles.bar}>
          <p>{!isPending && words.length > 0 && pluralWords(words.length)}</p>
          {words.length > 1 && <SortSelect value={sort} onChange={setSort} />}
        </div>
        {data && words.length === 0 && (
          <Centered>
            <p>Слів не знайдено.</p>
          </Centered>
        )}
        <div>
          {isPending && <Skeleton kind="row" count={6} />}
          {!isPending && !data && <LoadError onRetry={() => void refetch()} />}
          {words.map((w) => (
            <WordRow key={w.id} word={w} onEdit={(word) => openEdit(word)} />
          ))}
        </div>
      </main>
      {!isAll && (
        <RenameSheet
          open={renaming}
          name={name}
          onClose={() => setRenaming(false)}
          onRenamed={(next) => navigate(`/topic/${encodeURIComponent(next)}`, { replace: true })}
        />
      )}
    </Page>
  );
}
