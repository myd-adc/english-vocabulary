import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { qs } from "../api/client";
import { getDue, getWords } from "../api/endpoints";
import type { Word } from "../api/types";
import { Button } from "../components/Button";
import { Centered } from "../components/Centered";
import { useEditSheet } from "../components/EditSheet";
import { Flashcard } from "../components/Flashcard";
import { Header } from "../components/Header";
import { LoadError } from "../components/LoadError";
import { Page } from "../components/Page";
import { Quiz } from "../components/Quiz";
import { useRatings, useUnsavedRatings } from "../components/ratings";
import { Spinner } from "../components/Skeleton";
import { edited, newDeck, progress as deckProgress, rateHead, SESSION_SIZE, takeBatch, without } from "../lib/deck";
import type { Deck } from "../lib/deck";
import { pluralWords } from "../lib/plural";
import { readActivity, readDirection } from "../lib/settings";
import { stopSpeaking } from "../lib/speech";
import styles from "./Study.module.css";

type Phase =
  | { name: "loading" }
  | { name: "error" }
  | { name: "empty" }
  | { name: "notice"; text: string }
  | { name: "cards" }
  | { name: "quiz"; cards: Word[]; deck: Word[] }
  | { name: "done"; text: string };

/** /study?section=a&section=b — a flashcard session or a quiz over the chosen topics. */
export function Study() {
  const navigate = useNavigate();
  const openEdit = useEditSheet();
  const [params] = useSearchParams();
  const sections = params.getAll("section");
  const sectionKey = sections.join("\n");
  // The exercise and direction chosen on the review screen are fixed for the session.
  const [direction] = useState(readDirection);
  const [activity] = useState(readActivity);

  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [run, setRun] = useState(0);
  const [deck, setDeck] = useState<Deck>(() => newDeck([]));
  const [left, setLeft] = useState(0); // due words beyond this portion
  const [quizProgress, setQuizProgress] = useState("");
  const rated = useRef(-1); // a second tap on the same card does nothing
  const ratings = useRatings();
  const unsaved = useUnsavedRatings();

  // Load the session (again on "Ще раз" or for the next portion).
  useEffect(() => {
    let cancelled = false;
    setPhase({ name: "loading" });
    setQuizProgress("");
    (async () => {
      try {
        if (activity === "quiz") {
          const [deck, chosen] = await Promise.all([
            getWords({ limit: 1000 }),
            sections.length ? getWords({ limit: 1000, section: sections }) : null,
          ]);
          if (cancelled) return;
          const quizCards = (chosen ?? deck).words;
          if (deck.words.length < 4 || quizCards.length === 0) {
            const text =
              deck.words.length < 4 ? "Для квізу потрібно щонайменше 4 слова." : "У вибраних темах слів немає.";
            setPhase({ name: "notice", text });
          } else {
            setPhase({ name: "quiz", cards: quizCards, deck: deck.words });
          }
        } else {
          // Words rated a moment ago, or still waiting to be saved, are not due any more.
          await Promise.race([ratings.flush(), new Promise((resolve) => setTimeout(resolve, 3000))]);
          const waiting = new Set(ratings.pending().filter((r) => r.direction === direction).map((r) => r.id));
          const due = (await getDue(direction, sections)).filter((w) => !waiting.has(w.id));
          if (cancelled) return;
          const portion = takeBatch(due);
          rated.current = -1;
          setDeck(newDeck(portion.batch));
          setLeft(portion.left);
          setPhase(due.length ? { name: "cards" } : { name: "empty" });
        }
      } catch {
        if (!cancelled) setPhase({ name: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [run, activity, direction, sectionKey]); // `sections` is derived from sectionKey

  useEffect(() => stopSpeaking, []);

  const card = deck.queue[0];
  const repeat = !!card && deck.rated.has(card.id);

  // The next card comes at once; the rating is saved in the background and retried if that fails.
  // Only the first answer is saved: recalling a word minutes after seeing it says nothing about tomorrow.
  function rate(quality: number) {
    if (!card || rated.current === deck.shown) return;
    rated.current = deck.shown;
    if (!repeat) {
      const due = direction === "reverse" ? card.reverse_next_review : card.next_review;
      ratings.add({ id: card.id, quality, direction, due });
      void ratings.flush();
    }
    advance(rateHead(deck, quality));
  }

  function advance(next: Deck) {
    setDeck(next);
    if (next.queue.length) return;
    const n = next.rated.size;
    setPhase({ name: "done", text: n ? `Повторено слів: ${n}.` : "" });
  }

  function editCard() {
    if (!card) return;
    openEdit(card, {
      onSaved: (updated) => setDeck((d) => edited(d, updated)),
      onDeleted: () => advance(without(deck, card.id)),
    });
  }

  let progress = "";
  if (phase.name === "cards") progress = deckProgress(deck);
  else if (phase.name === "quiz") progress = quizProgress;

  return (
    <Page>
      <Header title="Навчання" back={`/review${qs({ section: sections })}`}>
        <span className={styles.progress}>{progress}</span>
      </Header>
      <main className={styles.main}>
        {phase.name === "loading" && (
          <Centered>
            <Spinner />
            Завантаження…
          </Centered>
        )}
        {phase.name === "error" && <LoadError onRetry={() => setRun((r) => r + 1)} />}
        {phase.name === "empty" && (
          <Centered>
            <p>На сьогодні слів немає.</p>
            <Button variant="secondary" onClick={() => navigate("/")}>
              На головну
            </Button>
          </Centered>
        )}
        {phase.name === "notice" && <Centered className={styles.notice}>{phase.text}</Centered>}
        {phase.name === "done" && (
          <Centered>
            <h2>Сесію завершено</h2>
            <p>{phase.text}</p>
            {unsaved > 0 && (
              <p role="status">Ще не збережено оцінок: {unsaved}. Збережу, щойно з'явиться зв'язок.</p>
            )}
            {activity === "cards" && left > 0 && <p>Залишилося на сьогодні: {pluralWords(left)}.</p>}
            {activity === "quiz" && <Button onClick={() => setRun((r) => r + 1)}>Ще раз</Button>}
            {activity === "cards" && left > 0 && (
              <Button onClick={() => setRun((r) => r + 1)}>Продовжити: {pluralWords(Math.min(left, SESSION_SIZE))}</Button>
            )}
            <Button variant={activity === "cards" && !left ? "primary" : "secondary"} onClick={() => navigate("/")}>
              На головну
            </Button>
          </Centered>
        )}
        {phase.name === "cards" && card && (
          <Flashcard key={`${deck.shown}:${card.id}`} card={card} direction={direction} repeat={repeat} onRate={rate} onEdit={editCard} />
        )}
        {phase.name === "quiz" && (
          <Quiz
            key={run}
            cards={phase.cards}
            pool={phase.deck}
            onProgress={setQuizProgress}
            onFinish={({ asked, correct }) => {
              setQuizProgress("");
              setPhase({
                name: "done",
                text: asked ? `Відповідей: ${asked}, правильних: ${correct}.` : "Квіз завершено без відповідей.",
              });
            }}
          />
        )}
      </main>
    </Page>
  );
}
