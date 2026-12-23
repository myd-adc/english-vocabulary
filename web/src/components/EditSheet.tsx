import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ApiError } from "../api/client";
import { createWord, defineWord, deleteWord, quickAdd, updateWord } from "../api/endpoints";
import { useInvalidateWords, useSections } from "../api/hooks";
import type { Word, WordFields } from "../api/types";
import { useExplainLang } from "../lib/explain";
import { wordChanges } from "../lib/wordChanges";
import { FALLBACK_TOPIC } from "../lib/words";
import { Button } from "./Button";
import { LinkButton } from "./LinkButton";
import { useConfirm } from "./confirm";
import { Mark } from "./Mark";
import { useQuick } from "./quick";
import { Field, Sheet, SheetActions, SheetError, SheetTitle } from "./Sheet";
import { TopicChips } from "./TopicChips";
import styles from "./EditSheet.module.css";
import sheetStyles from "./Sheet.module.css";

type FieldKey = keyof WordFields;
type Values = Record<FieldKey, string>;

const FIELDS: { key: FieldKey; label: string; kind: "input" | "textarea"; placeholder?: string }[] = [
  { key: "word", label: "Слово (англійською)", kind: "input" },
  { key: "translation", label: "Переклад", kind: "textarea" },
  { key: "section", label: "Тема", kind: "input" },
  { key: "main_translation", label: "Головне значення", kind: "input" },
  { key: "definition_uk", label: "Пояснення українською", kind: "textarea" },
  { key: "definition", label: "Пояснення англійською", kind: "textarea" },
  { key: "transcription", label: "Транскрипція (IPA)", kind: "input", placeholder: "/ˈæp.əl/" },
  { key: "part_of_speech", label: "Частина мови", kind: "input", placeholder: "іменник, дієслово…" },
  { key: "example", label: "Приклад (англійською)", kind: "textarea" },
  { key: "example_translation", label: "Переклад прикладу", kind: "textarea" },
  { key: "notes", label: "Нотатки", kind: "textarea" },
];

/** Always on screen; the rest open with "Більше полів". */
const MAIN_FIELDS: FieldKey[] = ["word", "translation", "section"];

/** Only the explanation in the chosen language is shown; the other one is kept as it is. */
const isExplainField = (key: FieldKey) => key === "definition" || key === "definition_uk";

const EMPTY: Values = Object.fromEntries(FIELDS.map((f) => [f.key, ""])) as Values;

export interface EditOptions {
  /** Field to focus (default: the word). */
  focus?: FieldKey;
  /** Topic pre-filled for a new word. */
  defaultSection?: string;
  /** Called with the saved word after editing an existing word. */
  onSaved?: (word: Word) => void;
  onDeleted?: () => void;
}

type OpenEdit = (word: Word | null, options?: EditOptions) => void;
const EditSheetContext = createContext<OpenEdit | null>(null);

/** Opens the add / edit sheet from anywhere under the provider. */
export function useEditSheet(): OpenEdit {
  const open = useContext(EditSheetContext);
  if (!open) throw new Error("useEditSheet outside EditSheetProvider");
  return open;
}

interface Session {
  id: number;
  word: Word | null;
  options: EditOptions;
}

export function EditSheetProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<Session>({ id: 0, word: null, options: {} });
  const [values, setValues] = useState<Values>(EMPTY);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<{ message: string; n: number } | null>(null);
  const [defining, setDefining] = useState(false);
  const [saving, setSaving] = useState<string | null>(null); // label shown on the save button
  const refs = useRef<Partial<Record<FieldKey, HTMLInputElement | HTMLTextAreaElement | null>>>({});
  const errorRef = useRef<HTMLParagraphElement>(null);
  const invalidate = useInvalidateWords();
  const confirm = useConfirm();
  const { wordChanged } = useQuick();
  const sections = useSections().data ?? [];
  const { lang: explainLang } = useExplainLang();
  const explainField = explainLang === "uk" ? "definition_uk" : "definition";

  const openEdit = useCallback<OpenEdit>((word, options = {}) => {
    const initial = { ...EMPTY };
    for (const { key } of FIELDS) {
      if (word) initial[key] = word[key] || "";
      else if (key === "section" && options.defaultSection !== FALLBACK_TOPIC) initial[key] = options.defaultSection ?? "";
    }
    setValues(initial);
    setMore(false);
    setError(null);
    setSession((s) => ({ id: s.id + 1, word, options }));
    setOpen(true);
  }, []);

  // Focus the requested field once the sheet is showing.
  useEffect(() => {
    if (!open) return;
    const focus = session.options.focus ?? "word";
    const el = refs.current[focus];
    el?.focus();
    if (focus === "section") el?.select();
  }, [session.id, open, session.options.focus]);

  useEffect(() => {
    errorRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [error]);

  const close = useCallback(() => setOpen(false), []);
  const fail = (message: string) => setError({ message, n: Date.now() });
  const { word: editing, options } = session;

  const readBody = () => {
    const body = {} as Record<FieldKey, string | null>;
    for (const { key } of FIELDS) body[key] = values[key].trim() || null;
    return body;
  };

  // New word without a translation: translate it automatically (same flow as the home input),
  // then apply the other fields typed in the sheet, if any.
  async function saveNewAuto(body: Record<FieldKey, string | null>) {
    setSaving("Перекладаю…");
    try {
      const r = await quickAdd(body.word!);
      if (r.status === "not_english") return fail("Це не схоже на англійське слово.");
      if (r.status === "unavailable") return fail("Автопереклад зараз недоступний. Введіть переклад вручну.");
      if (r.status === "exists") return fail(`«${r.word?.word}» уже є у словнику.`);
      const extra: Partial<WordFields> = {};
      for (const key of ["main_translation", "definition", "definition_uk", "transcription", "part_of_speech", "example", "example_translation", "notes", "section"] as const) {
        if (body[key]) extra[key] = body[key];
      }
      if (body.example) extra.example_translation = body.example_translation; // not that of the automatic example
      if (Object.keys(extra).length && r.word) {
        try {
          await updateWord(r.word.id, extra);
        } catch (err) {
          if (!(err instanceof ApiError)) throw err; // word is saved; only the extras failed
        }
      }
      close();
      await invalidate();
    } catch {
      fail("Не вдалося додати слово.");
    } finally {
      setSaving(null);
    }
  }

  async function save() {
    const body = readBody();
    if (!body.word) return fail("Введіть слово.");
    if (!editing && !body.translation) return saveNewAuto(body);
    if (!body.translation) return fail("Введіть переклад.");
    const changes = editing ? wordChanges(editing, { ...body, word: body.word, translation: body.translation }) : {};
    if (editing && !Object.keys(changes).length) return close();
    setSaving("Збереження…");
    try {
      const saved = editing
        ? await updateWord(editing.id, changes)
        : await createWord({ ...body, word: body.word, translation: body.translation });
      close();
      if (editing) {
        wordChanged(saved.id, saved);
        options.onSaved?.(saved);
      }
      await invalidate();
    } catch (err) {
      fail(err instanceof ApiError && err.status === 409 ? "Таке слово вже є." : "Не вдалося зберегти.");
    } finally {
      setSaving(null);
    }
  }

  async function define() {
    if (!editing || defining) return;
    setDefining(true);
    try {
      const w = await defineWord(editing.id, explainLang);
      wordChanged(w.id, w);
      setValues((v) => ({ ...v, [explainField]: w[explainField] || "" }));
      setError(null);
      await invalidate();
    } catch (err) {
      fail(err instanceof ApiError && err.status === 503 ? "Пояснення зараз недоступне." : "Не вдалося пояснити слово.");
    } finally {
      setDefining(false);
    }
  }

  async function remove() {
    if (!editing) return;
    const text = "Прогрес повторення теж зникне.";
    if (!(await confirm({ title: `Видалити «${editing.word}»?`, text, action: "Видалити" }))) return;
    try {
      await deleteWord(editing.id);
    } catch {
      return fail("Не вдалося видалити.");
    }
    close();
    wordChanged(editing.id, null);
    options.onDeleted?.();
    await invalidate();
  }

  // Typing narrows the topics down; a complete name shows them all again, to switch.
  const typed = values.section.trim().toLowerCase();
  const names = sections.map((s) => s.name).filter((t) => t !== FALLBACK_TOPIC);
  const topics = names.some((t) => t.toLowerCase() === typed) ? names : names.filter((t) => t.toLowerCase().includes(typed));

  const shown = FIELDS.filter(({ key }) => !isExplainField(key) || key === explainField);
  const extra = shown.filter(({ key }) => !MAIN_FIELDS.includes(key));
  const main = shown.filter(({ key }) => MAIN_FIELDS.includes(key));
  const filled = extra.filter(({ key }) => values[key].trim()).length;

  function field({ key, label, kind, placeholder }: (typeof FIELDS)[number]) {
    const id = `edit-${key}`;
    const common = {
      id,
      value: values[key],
      onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })),
      ref: (el: HTMLInputElement | HTMLTextAreaElement | null) => {
        refs.current[key] = el;
      },
    };
    return (
      <Field key={key} label={label} htmlFor={id}>
        {kind === "textarea" ? (
          <textarea
            {...common}
            rows={2}
            lang={key === "definition" ? "en" : key === "definition_uk" ? "uk" : undefined}
            placeholder={key === "translation" && !editing ? "Залиште порожнім — перекладу автоматично" : undefined}
          />
        ) : (
          <input
            {...common}
            type="text"
            autoComplete="off"
            autoCapitalize={key === "word" ? "off" : undefined}
            placeholder={placeholder}
          />
        )}
        {key === explainField && editing && !values[explainField].trim() && (
          <Button variant="secondary" className={styles.define} onClick={define} disabled={defining} busy={defining}>
            {defining ? "Пояснюю…" : explainLang === "uk" ? "Пояснити українською" : "Пояснити англійською"}
          </Button>
        )}
        {key === "section" && topics.length > 0 && (
          <TopicChips
            className={styles.topics}
            label="Наявні теми"
            topics={topics}
            value={values.section.trim()}
            onPick={(section) => setValues((v) => ({ ...v, section }))}
          />
        )}
      </Field>
    );
  }

  return (
    <EditSheetContext.Provider value={openEdit}>
      {children}
      <Sheet open={open} onClose={close} titleId="edit-title">
        <SheetTitle id="edit-title">{editing ? "Редагувати слово" : "Нове слово"}</SheetTitle>
        <EntryPreview word={values.word} topic={values.section} translation={values.main_translation || values.translation} />
        {main.map(field)}
        <LinkButton className={styles.more} aria-expanded={more} onClick={() => setMore((m) => !m)}>
          {more ? "Менше полів" : filled ? `Більше полів (заповнено: ${filled})` : "Більше полів"}
        </LinkButton>
        {more && extra.map(field)}
        {editing && (
          <Button variant="delete" className={styles.delete} onClick={remove}>
            Видалити слово
          </Button>
        )}
        {error && <SheetError key={error.n} message={error.message} ref={errorRef} />}
        <SheetActions onCancel={close} onSave={save} saveLabel={saving ?? "Зберегти"} saving={saving !== null} />
      </Sheet>
    </EditSheetContext.Provider>
  );
}

/** The entry as it will look: headword with its gloss beneath. Hidden until there is a word. */
function EntryPreview({ word, topic, translation }: { word: string; topic: string; translation: string }) {
  const w = word.trim();
  if (!w) return null;
  const gloss = translation.split("\n").find((l) => l.trim()) ?? "";
  return (
    <div className={sheetStyles.preview} aria-hidden="true">
      <span className={sheetStyles.previewWord}>
        <Mark topic={topic} lang="en">
          {w}
        </Mark>
      </span>
      {gloss && <span className={sheetStyles.previewGloss}>{gloss.trim()}</span>}
    </div>
  );
}
