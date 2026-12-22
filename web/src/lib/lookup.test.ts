import { describe, expect, test } from "vitest";
import { isUkrainian } from "./lookup";

describe("telling Ukrainian from English in the capture field", () => {
  test.each(["черепаха", "їжа", " кіт", "wi-fi роутер"])("%s is looked up", (text) => {
    expect(isUkrainian(text)).toBe(true);
  });
  test.each(["turtle", "give up", "", "café", "24/7"])("%s is added", (text) => {
    expect(isUkrainian(text)).toBe(false);
  });
});
