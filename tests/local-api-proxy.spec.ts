import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import {
  createServer,
  request as httpRequest,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import type { Plugin, ViteDevServer } from "vite";

import { cliTokenSource, LOCAL_API_PROXY_PATH, localApiProxy, type TokenSource } from "../vite.local-api-proxy.ts";

// The local API proxy runs only in the Vite dev server, so it is exercised here directly: a
// stand-in for the local Binance API records what arrives, and the plugin's middleware serves a
// loopback HTTP server the way the dev server mounts it.

interface Arrival {
  method: string;
  url: string;
  headers: IncomingMessage["headers"];
  body: string;
}

async function listen(server: Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function close(server: Server): Promise<void> {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

async function startApi(arrivals: Arrival[]) {
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    arrivals.push({ method: request.method ?? "", url: request.url ?? "", headers: request.headers, body });
    response.statusCode = request.url === "/v1/refuses-the-token" ? 401 : 200;
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ path: request.url }));
  });
  return { server, origin: await listen(server) };
}

async function startDevServer(plugin: Plugin, warnings: string[]) {
  let middleware!: (request: IncomingMessage, response: ServerResponse, next: () => void) => void;
  const devServer = {
    middlewares: { use: (handler: typeof middleware) => (middleware = handler) },
    config: { logger: { warn: (message: string) => warnings.push(message) } },
  } as unknown as ViteDevServer;
  (plugin.configureServer as (server: ViteDevServer) => void)(devServer);
  const server = createServer((request, response) =>
    middleware(request, response, () => {
      response.statusCode = 404;
      response.end("served by Vite");
    }),
  );
  return { server, origin: await listen(server) };
}

/** A raw request, so that headers a browser or fetch would not let a page set can be sent. */
function send(origin: string, path: string, init: { method?: string; headers?: OutgoingHttpHeaders; body?: string } = {}) {
  return new Promise<{ status: number; headers: IncomingMessage["headers"]; body: string }>((resolve, reject) => {
    const outgoing = httpRequest(`${origin}${path}`, { method: init.method ?? "GET", headers: init.headers }, (response) => {
      let body = "";
      response.on("data", (chunk) => (body += chunk));
      response.on("end", () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body }));
    });
    outgoing.on("error", reject);
    outgoing.end(init.body);
  });
}

async function withProxy(
  readToken: TokenSource,
  run: (context: { api: string; dev: string; arrivals: Arrival[]; warnings: string[] }) => Promise<void>,
) {
  const arrivals: Arrival[] = [];
  const warnings: string[] = [];
  const api = await startApi(arrivals);
  const dev = await startDevServer(localApiProxy({ target: api.origin, readToken }), warnings);
  try {
    await run({ api: api.origin, dev: dev.origin, arrivals, warnings });
  } finally {
    await close(dev.server);
    await close(api.server);
  }
}

test("forwards the page's API requests with the developer's token and no identity the page sends", async () => {
  await withProxy(async () => "developer-token", async ({ dev, arrivals }) => {
    const read = await send(dev, `${LOCAL_API_PROXY_PATH}/v1/project-state/configuration?probe=1`, {
      headers: {
        "sec-fetch-site": "same-origin",
        authorization: "Bearer token-the-page-chose",
        "x-user-uid": "66666666-6666-4666-8666-666666666666",
        cookie: "session=page",
        accept: "application/json",
      },
    });
    const write = await send(dev, `${LOCAL_API_PROXY_PATH}/v1/universes`, {
      method: "POST",
      headers: { origin: dev, "sec-fetch-site": "same-origin", "content-type": "application/json" },
      body: JSON.stringify({ name: "Top 10 crypto", top_n: 10 }),
    });

    expect(read.status).toBe(200);
    expect(JSON.parse(read.body)).toEqual({ path: "/v1/project-state/configuration?probe=1" });
    expect(read.headers["cache-control"]).toBe("no-store");
    expect(write.status).toBe(200);
    expect(arrivals.map(({ method, url }) => [method, url])).toEqual([
      ["GET", "/v1/project-state/configuration?probe=1"],
      ["POST", "/v1/universes"],
    ]);
    for (const arrival of arrivals) {
      expect(arrival.headers.authorization).toBe("Bearer developer-token");
      expect(arrival.headers["x-user-uid"]).toBeUndefined();
      expect(arrival.headers.cookie).toBeUndefined();
      expect(arrival.headers.origin).toBeUndefined();
    }
    expect(arrivals[0].headers.accept).toBe("application/json");
    expect(arrivals[1].headers["content-type"]).toBe("application/json");
    expect(JSON.parse(arrivals[1].body)).toEqual({ name: "Top 10 crypto", top_n: 10 });
  });
});

test("refuses other sites, other hosts and destinations outside the local API", async () => {
  await withProxy(async () => "developer-token", async ({ dev, arrivals }) => {
    const path = `${LOCAL_API_PROXY_PATH}/v1/universes/remove`;
    const refused = [
      await send(dev, path, { method: "POST", headers: { "sec-fetch-site": "cross-site" } }),
      await send(dev, path, { method: "POST", headers: { origin: "https://attacker.example" } }),
      await send(dev, path, { headers: { host: "attacker.example" } }),
      await send(dev, `${LOCAL_API_PROXY_PATH}//attacker.example/v1/assets`),
      await send(dev, path, { method: "TRACE" }),
    ];
    const elsewhere = await send(dev, "/assets");

    expect(refused.map(({ status }) => status)).toEqual([403, 403, 403, 400, 405]);
    expect(elsewhere).toMatchObject({ status: 404, body: "served by Vite" });
    expect(arrivals).toEqual([]);
  });
});

test("answers 503 without the developer's token and says why once", async () => {
  const unavailable: TokenSource = async () => {
    throw new Error("`mainsequence --json auth token` failed. Sign in with `mainsequence login`, or set MAINSEQUENCE_CLI.");
  };
  await withProxy(unavailable, async ({ dev, arrivals, warnings }) => {
    const first = await send(dev, `${LOCAL_API_PROXY_PATH}/health`);
    const second = await send(dev, `${LOCAL_API_PROXY_PATH}/health`);

    expect([first.status, second.status]).toEqual([503, 503]);
    expect(JSON.parse(first.body).detail).toContain("mainsequence login");
    expect(warnings).toHaveLength(1);
    expect(arrivals).toEqual([]);
  });
});

test("passes the API's 401 through and names the backend mismatch", async () => {
  await withProxy(async () => "token-of-another-backend", async ({ dev, warnings }) => {
    const refused = await send(dev, `${LOCAL_API_PROXY_PATH}/v1/refuses-the-token`);

    expect(refused.status).toBe(401);
    expect(warnings).toEqual([expect.stringContaining("MAINSEQUENCE_ENDPOINT")]);
  });
});

test("asks the mainsequence CLI for the token and renews it before it expires", async () => {
  const directory = mkdtempSync(join(tmpdir(), "binance-monitor-cli-"));
  const calls = join(directory, "calls");
  const expiresAt = join(directory, "expires-at");
  const cli = join(directory, "mainsequence");
  writeFileSync(calls, "");
  writeFileSync(
    cli,
    [
      "#!/bin/sh",
      `echo "$*" >> "${calls}"`,
      `count=$(wc -l < "${calls}" | tr -d ' ')`,
      `printf '{"endpoint":"http://127.0.0.1:8000","access_token":"token-%s","token_type":"Bearer","expires_at":%s}' "$count" "$(cat "${expiresAt}")"`,
      "",
    ].join("\n"),
  );
  chmodSync(cli, 0o755);
  const now = () => Math.floor(Date.now() / 1000);

  writeFileSync(expiresAt, String(now() + 300));
  const lasting = cliTokenSource(cli);
  expect([await lasting(), await lasting()]).toEqual(["token-1", "token-1"]);
  expect(readFileSync(calls, "utf8")).toBe("--json auth token\n");

  writeFileSync(expiresAt, String(now() + 30));
  const expiring = cliTokenSource(cli);
  expect([await expiring(), await expiring()]).toEqual(["token-2", "token-2"]);
  await new Promise((resolve) => setTimeout(resolve, 5_100));
  expect(await expiring()).toBe("token-3");

  const failing = join(directory, "failing");
  writeFileSync(failing, "#!/bin/sh\necho '{\"access_token\":\"must-not-leak\"}'\nexit 1\n");
  chmodSync(failing, 0o755);
  const error = await cliTokenSource(failing)().catch((reason: Error) => reason);
  expect(error).toBeInstanceOf(Error);
  expect((error as Error).message).toContain("mainsequence login");
  expect((error as Error).message).not.toContain("must-not-leak");
});
