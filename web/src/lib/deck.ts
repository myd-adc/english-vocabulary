import type { Word } from "../api/types";
import { shuffle } from "./words";

/** Cards in one session; the rest of the queue is offered when it ends. */
export const SESSION_SIZE = 20;
/** Other cards shown before a forgotten one comes back. */
const GAP = 5;

/** A card session: the first card in the queue is the one on screen. */
export interface Deck {
  queue: Word[];
  /** Cards already answered, repeats included. */
  shown: number;
  /** Words whose first answer is in. Only that one counts for the schedule. */
  rated: ReadonlySet<number>;
}

/** `due` comes with the longest waiting words first: take those, then mix them. */
export function takeBatch(due: Word[]): { batch: Word[]; left: number } {
  const batch = shuffle(due.slice(0, SESSION_SIZE));
  return { batch, left: due.length - batch.length };
}

export const newDeck = (queue: Word[]): Deck => ({ queue, shown: 0, rated: new Set() });

/** Answers the card on screen: a forgotten word returns a few cards later, until it is recalled. */
export function rateHead(deck: Deck, quality: number): Deck {
  const [card, ...rest] = deck.queue;
  if (!card) return deck;
  if (quality < 3) rest.splice(GAP, 0, card);
  return { queue: rest, shown: deck.shown + 1, rated: new Set(deck.rated).add(card.id) };
}

export const progress = (deck: Deck): string => `${deck.shown + 1} / ${deck.shown + deck.queue.length}`;

export const edited = (deck: Deck, word: Word): Deck => ({
  ...deck,
  queue: deck.queue.map((c) => (c.id === word.id ? { ...c, ...word } : c)),
});

export const without = (deck: Deck, id: number): Deck => ({ ...deck, queue: deck.queue.filter((c) => c.id !== id) });
