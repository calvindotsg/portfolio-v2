import {spawn} from "node:child_process";
import {once} from "node:events";
import {readFileSync} from "node:fs";
import {connect, createServer, type AddressInfo, type Socket} from "node:net";
import {setTimeout as sleep} from "node:timers/promises";
import {expect, it} from "vitest";

/**
 * THE GATE'S BROWSER ROWS LOAD PAGES SIX AT A TIME, AND A SERVER WITH A SHORT QUEUE FAILS A GOOD PAGE.
 *
 * `python -m http.server` let 5 connections wait. Under six browsers the next ones were reset, a
 * stylesheet did not load, and the accessibility row went red on a page with nothing wrong.
 *
 * A burst against a running server drops connections only when the machine is slow enough, so the
 * server is paused first, and its queue has to hold the whole burst until it runs again.
 */
const BURST = 100;

// The gate's own choice on a Mac, and never a newer one: Python 3.15 queues 128 by itself, so it would pass serve.py
// with its one setting gone.
const PYTHON = "/usr/bin/python3";

const freePort = async () => {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const {port} = probe.address() as AddressInfo;
  probe.close();
  await once(probe, "close");
  return port;
};

const answers = async (port: number) => {
  for (let i = 0; i < 100; i++) {
    if (await fetch(`http://127.0.0.1:${port}/`).then((r) => r.ok, () => false)) return true;
    await sleep(100);
  }
  return false;
};

/** How many of BURST requests, sent while the server is paused, its queue holds until it answers them. */
const held = async (command: (port: number) => string[]) => {
  const port = await freePort();
  const server = spawn(PYTHON, command(port), {stdio: "ignore"});
  const sockets: Socket[] = [];
  try {
    expect(await answers(port)).toBe(true);
    server.kill("SIGSTOP");
    // A full queue looks different on each system: Linux leaves the next connection waiting, macOS lets it connect and
    // resets it. So a request counts only when it connected during the pause and was answered after it.
    let paused = true;
    let waiting = 0;
    let answered = 0;
    for (let i = 0; i < BURST; i++) {
      const socket = connect(port, "127.0.0.1");
      sockets.push(socket);
      let counted = false;
      const settle = (ok: boolean) => {
        if (!counted) return;
        counted = false;
        waiting--;
        if (ok) answered++;
      };
      socket.on("connect", () => {
        counted = paused;
        if (counted) waiting++;
        socket.write("GET / HTTP/1.0\r\n\r\n");
      });
      socket.on("data", (data) => settle(data.toString().startsWith("HTTP/1.0 200")));
      socket.on("error", () => settle(false));
      socket.on("close", () => settle(false));
    }
    await sleep(1000);
    paused = false;
    server.kill("SIGCONT");
    for (let i = 0; i < 100 && waiting > 0; i++) await sleep(100);
    return answered;
  } finally {
    for (const socket of sockets) socket.destroy();
    server.kill("SIGKILL");
  }
};

it("holds a burst of requests and answers every one", async () => {
  expect(await held((port) => ["scripts/gate/serve.py", `${port}`, "public"])).toBe(BURST);
});

it("sees a queue of 5, the old server's, drop part of the burst", async () => {
  const old = (port: number) => `import http.server as h
h.ThreadingHTTPServer.request_queue_size = 5
h.ThreadingHTTPServer(("127.0.0.1", ${port}), h.SimpleHTTPRequestHandler).serve_forever()`;
  expect(await held((port) => ["-c", old(port)])).toBeLessThan(BURST);
});

it("the gate serves dist/ with it", () => {
  const gate = readFileSync("gate", "utf8");
  expect(gate).toContain('"$PY" scripts/gate/serve.py "$port" dist ');
  expect(gate).not.toContain("-m http.server");
});
