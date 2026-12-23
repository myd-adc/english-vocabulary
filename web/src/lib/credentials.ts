/** What is wrong with the typed email, or "". */
export function emailProblem(email: string): string {
  if (!email) return "Введіть email.";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "" : "Перевірте email: має бути як name@example.com.";
}

/** `isNew`: the password is being chosen, not entered. */
export function passwordProblem(password: string, isNew: boolean): string {
  if (!password) return "Введіть пароль.";
  return isNew && password.length < 6 ? "Пароль має містити щонайменше 6 символів." : "";
}
