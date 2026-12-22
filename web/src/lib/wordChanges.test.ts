import { expect, test } from "vitest";
import type { Word, WordFields } from "../api/types";
import { wordChanges } from "./wordChanges";

const fields: WordFields = {
  word: "run", translation: "дієслово: бігти, керувати", main_translation: "бігти", section: "Рух",
  transcription: null, part_of_speech: null, example: null, example_translation: null, notes: null,
  definition: null, definition_uk: "швидко рухатися",
};
const saved = { id: 1, ...fields } as Word;

test("nothing edited means nothing to send", () => {
  expect(wordChanges(saved, fields)).toEqual({});
});

test("only the edited fields are sent", () => {
  expect(wordChanges(saved, { ...fields, section: "Спорт", definition_uk: null })).toEqual({
    section: "Спорт", definition_uk: null,
  });
});

test("a new translation without the old main meaning does not send the old one", () => {
  expect(wordChanges(saved, { ...fields, translation: "запускати" })).toEqual({ translation: "запускати" });
});

test("a main meaning still present in the new translation is kept", () => {
  const translation = "дієслово: Бігти, керувати, тікати";
  expect(wordChanges(saved, { ...fields, translation })).toEqual({ translation, main_translation: "бігти" });
});

test("a main meaning made of two words is kept only when both remain", () => {
  const two = { ...saved, main_translation: "бігти, керувати" };
  const edited = { ...fields, main_translation: "бігти, керувати", translation: "бігти" };
  expect(wordChanges(two, edited)).toEqual({ translation: "бігти" });
});

test("a main meaning edited together with the translation is sent", () => {
  expect(wordChanges(saved, { ...fields, translation: "запускати", main_translation: "запускати" })).toEqual({
    translation: "запускати", main_translation: "запускати",
  });
});
