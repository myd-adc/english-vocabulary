import { beforeEach, expect, test, vi } from "vitest";

const auth = {
  onAuthStateChange: vi.fn(),
  getSession: vi.fn(),
  signOut: vi.fn(),
};
vi.mock("./supabase", () => ({ supabase: { auth }, authStorageKey: "sb-x-auth-token" }));

const disk = new Map<string, string>();
vi.stubGlobal("window", {
  localStorage: {
    getItem: (k: string) => disk.get(k) ?? null,
    removeItem: (k: string) => void disk.delete(k),
  },
});
const net = { onLine: true };
vi.stubGlobal("navigator", net);

const { currentAccessToken, signOut, storedSession } = await import("./auth");
const session = { access_token: "old", refresh_token: "r", expires_at: 1, user: { id: "u1", email: "a@b.c" } };

beforeEach(() => {
  vi.clearAllMocks();
  net.onLine = true;
  disk.clear();
  disk.set("sb-x-auth-token", JSON.stringify(session));
});

test("an expired session is still found on the device", () => {
  expect(storedSession()?.user.id).toBe("u1");
  disk.set("sb-x-auth-token", "{oops");
  expect(storedSession()).toBeNull();
  disk.set("sb-x-auth-token", '{"access_token":"x"}');
  expect(storedSession()).toBeNull();
});

test("a session that could not be renewed is a connection problem, not a missing sign-in", async () => {
  auth.getSession.mockResolvedValue({ data: { session: null }, error: new Error("retryable") });
  await expect(currentAccessToken()).rejects.toBeInstanceOf(TypeError);
  disk.clear();
  expect(await currentAccessToken()).toBeNull();
});

test("offline requests fail at once instead of waiting for a new token", async () => {
  net.onLine = false;
  await expect(currentAccessToken()).rejects.toBeInstanceOf(TypeError);
  expect(auth.getSession).not.toHaveBeenCalled();
});

test("signing out works offline and when the server does not answer", async () => {
  net.onLine = false;
  await signOut();
  expect(storedSession()).toBeNull();

  net.onLine = true;
  disk.set("sb-x-auth-token", JSON.stringify(session));
  auth.signOut.mockResolvedValue({ error: new Error("retryable") });
  await signOut();
  expect(storedSession()).toBeNull();
});
