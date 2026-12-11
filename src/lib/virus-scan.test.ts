import { createServer, type Server } from "node:net";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { scanWithClamd } from "./virus-scan";

// A stand-in for clamd that reads the INSTREAM protocol, and finds a virus
// in any upload containing the word "EICAR".
describe("scanWithClamd", () => {
  let server: Server;
  let address = "";

  beforeAll(async () => {
    server = createServer((socket) => {
      let received = Buffer.alloc(0);
      socket.on("data", (chunk) => {
        received = Buffer.concat([received, chunk]);
        if (!received.subarray(-4).equals(Buffer.alloc(4))) return;
        // Skip the command, then join the chunks.
        let offset = "zINSTREAM\0".length;
        const parts: Buffer[] = [];
        for (;;) {
          const length = received.readUInt32BE(offset);
          offset += 4;
          if (length === 0) break;
          parts.push(received.subarray(offset, offset + length));
          offset += length;
        }
        const content = Buffer.concat(parts).toString("latin1");
        socket.end(
          content.includes("EICAR")
            ? "stream: Eicar-Test-Signature FOUND\0"
            : "stream: OK\0",
        );
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const { port } = server.address() as { port: number };
    address = `tcp://127.0.0.1:${port}`;
  });

  afterAll(() => {
    server.close();
  });

  it("reads clean and infected verdicts", async () => {
    // Larger than one chunk, to check they are joined.
    const clean = new Uint8Array(150_000).fill(65);
    expect(await scanWithClamd(clean, address)).toBe("clean");
    const infected = new TextEncoder().encode("X5O!P%@AP EICAR test");
    expect(await scanWithClamd(infected, address)).toBe("infected");
  });

  it("fails when nothing answers", async () => {
    await expect(
      scanWithClamd(new Uint8Array(10), "tcp://127.0.0.1:1"),
    ).rejects.toThrow();
  });
});
