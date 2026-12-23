import { describe, expect, test } from "vitest";
import { emailProblem, passwordProblem } from "./credentials";

describe("sign-in fields are checked by the app, not by browser bubbles", () => {
  test.each([
    ["", "Введіть email."],
    ["olena", "Перевірте email: має бути як name@example.com."],
    ["olena@mail", "Перевірте email: має бути як name@example.com."],
    ["olena@example.com", ""],
  ])("email %j", (email, problem) => expect(emailProblem(email)).toBe(problem));

  test("an existing password only has to be there", () => {
    expect(passwordProblem("", false)).toBe("Введіть пароль.");
    expect(passwordProblem("abc", false)).toBe("");
  });
  test("a new password needs six characters", () => {
    expect(passwordProblem("abcde", true)).toBe("Пароль має містити щонайменше 6 символів.");
    expect(passwordProblem("abcdef", true)).toBe("");
  });
});
