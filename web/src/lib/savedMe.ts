import type { Me } from "../api/types";
import { deviceStorage } from "./storage";

const key = (userId: string) => `glossa-me:${userId}`;

/** The server's last answer about this person: lets the app open before (or without) the next one. */
export function readMe(userId: string): Me | undefined {
  try {
    const me = JSON.parse(deviceStorage().getItem(key(userId)) ?? "null") as Me | null;
    return me?.id === userId ? me : undefined;
  } catch {
    return undefined;
  }
}

export function saveMe(me: Me) {
  try {
    deviceStorage().setItem(key(me.id), JSON.stringify(me));
  } catch {
    // the next start waits for the server, as on the first one
  }
}

export function forgetMe(userId: string) {
  try {
    deviceStorage().removeItem(key(userId));
  } catch {
    // nothing was saved either
  }
}
