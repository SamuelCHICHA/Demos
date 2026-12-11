import { connect } from "node:net";

export type ScanResult =
  { ok: true } | { ok: false; reason: "infected" | "unavailable" };

/**
 * Sends `bytes` to a ClamAV daemon with its INSTREAM command and reads the
 * verdict. `address` is like "tcp://127.0.0.1:3310".
 */
export function scanWithClamd(
  bytes: Uint8Array,
  address: string,
  { timeoutMs = 15_000 } = {},
): Promise<"clean" | "infected"> {
  const url = new URL(address);
  return new Promise((resolve, reject) => {
    const socket = connect({
      host: url.hostname,
      port: Number(url.port || 3310),
    });
    const chunks: Buffer[] = [];
    socket.setTimeout(timeoutMs, () =>
      socket.destroy(new Error("ClamAV did not answer in time")),
    );
    socket.on("error", reject);
    socket.on("data", (chunk) => chunks.push(chunk));
    socket.on("end", () => {
      const answer = Buffer.concat(chunks).toString("utf8").replace(/\0$/, "");
      if (answer.endsWith("OK")) resolve("clean");
      else if (answer.endsWith("FOUND")) resolve("infected");
      else reject(new Error(`ClamAV answered: ${answer}`));
    });
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const chunkSize = 64 * 1024;
      for (let start = 0; start < bytes.length; start += chunkSize) {
        const chunk = bytes.subarray(start, start + chunkSize);
        const length = Buffer.alloc(4);
        length.writeUInt32BE(chunk.length);
        socket.write(length);
        socket.write(chunk);
      }
      socket.end(Buffer.alloc(4));
    });
  });
}

let warned = false;

/**
 * Scans an upload before anything else reads it. Without a ClamAV daemon
 * (CLAMAV_URL), uploads are refused, unless VIRUS_SCAN=off says this is a
 * development computer.
 */
export async function scanUpload(bytes: Uint8Array): Promise<ScanResult> {
  const address = process.env.CLAMAV_URL;
  if (!address) {
    if (process.env.VIRUS_SCAN === "off") {
      if (!warned) {
        console.warn("VIRUS_SCAN=off: uploads are not scanned for viruses.");
        warned = true;
      }
      return { ok: true };
    }
    console.error("CLAMAV_URL is not set: uploads are refused.");
    return { ok: false, reason: "unavailable" };
  }
  try {
    const verdict = await scanWithClamd(bytes, address);
    return verdict === "clean"
      ? { ok: true }
      : { ok: false, reason: "infected" };
  } catch (error) {
    console.error("Could not scan an upload", error);
    return { ok: false, reason: "unavailable" };
  }
}
