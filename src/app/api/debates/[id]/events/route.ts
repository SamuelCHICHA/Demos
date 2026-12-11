import type { NextRequest } from "next/server";

import { getDebate, listMessages } from "@/db/debates";
import { subscribeToDebate } from "@/lib/debate-events";
import { debateState } from "@/lib/debates";

/** Keeps proxies from closing a quiet connection. */
const HEARTBEAT_MS = 25_000;

/**
 * The live messages of a debate, as Server-Sent Events. A page that
 * reconnects says the last message it has, with the Last-Event-ID header or
 * `?after=`, and gets the ones it missed first.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/api/debates/[id]/events">,
) {
  const { id } = await params;
  const debateId = /^\d{1,9}$/.test(id) ? Number(id) : null;
  const debate = debateId === null ? null : await getDebate(debateId);
  if (!debate || debateId === null) {
    return new Response("Not found", { status: 404 });
  }

  const lastSeen = Number(
    request.headers.get("last-event-id") ??
      request.nextUrl.searchParams.get("after") ??
      0,
  );
  let lastSent = Number.isSafeInteger(lastSeen) && lastSeen > 0 ? lastSeen : 0;

  const encoder = new TextEncoder();
  let stop = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      // Sends happen one after another, so messages keep their order.
      let queue = Promise.resolve();
      const send = (text: string) => {
        if (!closed) controller.enqueue(encoder.encode(text));
      };
      const close = () => {
        if (closed) return;
        closed = true;
        stop();
        controller.close();
      };
      const sendNew = () =>
        (queue = queue
          .then(async () => {
            if (closed) return;
            for (const message of await listMessages(debateId, {
              after: lastSent,
            })) {
              send(
                `id: ${message.id}\nevent: message\ndata: ${JSON.stringify(message)}\n\n`,
              );
              lastSent = message.id;
            }
          })
          .catch((error) => console.error("Could not send messages", error)));

      const unsubscribe = await subscribeToDebate(debateId, () => sendNew());
      const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);
      const msUntilEnd = debate.endsAt.getTime() - Date.now();
      const ending = setTimeout(
        () =>
          void queue.then(() => {
            send("event: ended\ndata: {}\n\n");
            close();
          }),
        Math.max(0, Math.min(msUntilEnd, 2 ** 31 - 1)),
      );
      stop = () => {
        unsubscribe();
        clearInterval(heartbeat);
        clearTimeout(ending);
      };
      request.signal.addEventListener("abort", close);

      // Ask browsers to wait 3 seconds before reconnecting.
      send("retry: 3000\n\n");
      await sendNew();
      if (debateState(debate, new Date()) === "cancelled") {
        send("event: ended\ndata: {}\n\n");
        close();
      }
    },
    cancel() {
      stop();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
