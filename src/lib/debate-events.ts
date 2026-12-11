import { EventEmitter } from "node:events";

import { client } from "@/db";

import { DEBATE_CHANNEL } from "./debates";

/**
 * Tells this server's live pages about new debate messages. One Postgres
 * connection listens for every debate, whichever server saved the message,
 * and passes each message's id to the pages of its debate.
 */
type Hub = { emitter: EventEmitter; listening: Promise<unknown> };

// Kept on globalThis so reloading code in development doesn't add listeners.
const store = globalThis as { debateHub?: Hub };

function hub(): Hub {
  if (!store.debateHub) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(0);
    const listening = client.listen(DEBATE_CHANNEL, (payload) => {
      try {
        const { debateId, id } = JSON.parse(payload) as {
          debateId: number;
          id: number;
        };
        emitter.emit(String(debateId), id);
      } catch (error) {
        console.error("Unreadable debate notification", error);
      }
    });
    store.debateHub = { emitter, listening };
  }
  return store.debateHub;
}

/** Calls `onMessage` with each new message id. Returns how to stop. */
export async function subscribeToDebate(
  debateId: number,
  onMessage: (id: number) => void,
): Promise<() => void> {
  const { emitter, listening } = hub();
  await listening;
  emitter.on(String(debateId), onMessage);
  return () => emitter.off(String(debateId), onMessage);
}
