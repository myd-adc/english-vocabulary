import { expect, test, vi } from "vitest";

const listeners: ((event: string, session: unknown) => void)[] = [];
vi.mock("./supabase", () => ({
  supabase: { auth: { onAuthStateChange: (cb: (typeof listeners)[number]) => void listeners.push(cb) } },
}));
const { isRecovery } = await import("./auth");
const emit = (event: string) => listeners.forEach((l) => l(event, {}));

test("a password-reset link is noticed before any screen is drawn", () => {
  expect(isRecovery()).toBe(false);
  emit("PASSWORD_RECOVERY");
  emit("INITIAL_SESSION");
  expect(isRecovery()).toBe(true);
  emit("SIGNED_OUT");
  expect(isRecovery()).toBe(false);
});
