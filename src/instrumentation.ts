/** How often the lifecycle engine runs. */
const LIFECYCLE_INTERVAL_MS = 60_000;

/**
 * Runs once when the server starts. Starts the lifecycle engine, which moves
 * proposals to their next stage when it is time, by calling its route every
 * minute. Without CRON_SECRET it stays off, for example when an outside cron
 * job calls the route instead.
 */
export function register() {
  const secret = process.env.CRON_SECRET;
  const base = process.env.BETTER_AUTH_URL;
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NEXT_PHASE === "phase-production-build" ||
    !secret ||
    !base
  ) {
    return;
  }

  const tick = async () => {
    try {
      const response = await fetch(new URL("/api/lifecycle", base), {
        method: "POST",
        headers: { authorization: `Bearer ${secret}` },
      });
      if (!response.ok) {
        console.error(`Lifecycle engine: HTTP ${response.status}`);
      }
    } catch (error) {
      console.error("Lifecycle engine: could not run", error);
    }
  };

  // The first run waits for the server to accept requests.
  setTimeout(tick, 5_000).unref();
  setInterval(tick, LIFECYCLE_INTERVAL_MS).unref();
}
