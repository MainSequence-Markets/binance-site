/**
 * Binance API requests of a page opened from the Vite dev server, where no Command Center host
 * delegates them. The local Binance Connectors API installs the Main Sequence SDK request identity,
 * so in local mode every request needs `Authorization: Bearer <access token>` of a user of the
 * backend at its `MAINSEQUENCE_ENDPOINT`. The page sends its API requests to its own dev server
 * under `/__binance_api__`; the dev server forwards them to the local API with the developer's
 * current access token, which it asks the `mainsequence` CLI for (`mainsequence --json auth token`)
 * and renews before it expires. The page never holds the token, and a build never contains it.
 *
 * Only same-origin requests from this machine are forwarded, so no other site or computer can act
 * as the developer through the dev server. The checks follow the Command Center SDK's
 * `platformRequestProxy` (`@dev-mainsequence/command-center-sdk/vite`, 0.5).
 */
import { execFile } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";

/** The path the page's development transport (`src/transport.ts`) sends API requests to. */
export const LOCAL_API_PROXY_PATH = "/__binance_api__";

const PROXIED_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const FORWARDED_REQUEST_HEADERS = ["accept", "content-type"];
const MAX_REQUEST_BODY_BYTES = 1024 * 1024;
const LOOPBACK_IPV4 = /^127(?:\.\d{1,3}){3}$/u;
// The CLI renews a token that expires within a minute, so asking again inside that minute
// returns a fresh one.
const RENEW_BEFORE_EXPIRY_MS = 45_000;

export type TokenSource = () => Promise<string>;

export interface LocalApiProxyOptions {
  /** Origin of the local Binance Connectors API, for example `http://127.0.0.1:8321`. */
  target: string;
  prefix?: string;
  /** The developer's current access token. Defaults to the `mainsequence` CLI. */
  readToken?: TokenSource;
}

export function localApiProxy({ target, prefix = LOCAL_API_PROXY_PATH, readToken = cliTokenSource() }: LocalApiProxyOptions): Plugin {
  const apiOrigin = readApiOrigin(target);
  return {
    name: `binance-connectors:local-api-proxy:${prefix}`,
    apply: "serve",
    configureServer(server) {
      const logger = server.config.logger;
      const warnOnce = onceEach((message: string) => logger.warn(`[local-api-proxy] ${message}`));
      // Added directly, so it runs before Vite serves files or falls back to the page.
      server.middlewares.use((request, response, next) => {
        const url = request.url ?? "";
        if (!url.startsWith(`${prefix}/`)) {
          next();
          return;
        }
        void forward(request, response, url.slice(prefix.length), {
          apiOrigin,
          readToken,
          warnOnce,
        });
      });
    },
  };
}

/** Ask the `mainsequence` CLI for the developer's access token; reuse it until shortly before expiry. */
export function cliTokenSource(
  cli = process.env.MAINSEQUENCE_CLI?.trim() || "mainsequence",
): TokenSource {
  let current: { token: string; renewAt: number } | null = null;
  let pending: Promise<string> | null = null;
  return async () => {
    if (current && Date.now() < current.renewAt) return current.token;
    pending ??= readCliToken(cli)
      .then(({ token, expiresAt }) => {
        const renewAt = expiresAt === null ? Date.now() + 60_000 : expiresAt * 1000 - RENEW_BEFORE_EXPIRY_MS;
        current = { token, renewAt: Math.max(renewAt, Date.now() + 5_000) };
        return token;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  };
}

function readCliToken(cli: string): Promise<{ token: string; expiresAt: number | null }> {
  const command = `${cli} --json auth token`;
  return new Promise((resolve, reject) => {
    execFile(cli, ["--json", "auth", "token"], { timeout: 30_000, maxBuffer: 64 * 1024 }, (error, stdout) => {
      if (error) {
        reject(new Error(`\`${command}\` failed. Sign in with \`mainsequence login\`, or set MAINSEQUENCE_CLI.`));
        return;
      }
      let payload: { access_token?: unknown; expires_at?: unknown };
      try {
        payload = JSON.parse(stdout) as typeof payload;
      } catch {
        reject(new Error(`\`${command}\` did not print JSON.`));
        return;
      }
      const token = payload.access_token;
      if (typeof token !== "string" || !token || /[\s]/u.test(token)) {
        reject(new Error(`\`${command}\` printed no access token.`));
        return;
      }
      resolve({ token, expiresAt: typeof payload.expires_at === "number" ? payload.expires_at : null });
    });
  });
}

interface ForwardContext {
  apiOrigin: string;
  readToken: TokenSource;
  warnOnce: (message: string) => void;
}

async function forward(
  request: IncomingMessage,
  response: ServerResponse,
  pathAndQuery: string,
  { apiOrigin, readToken, warnOnce }: ForwardContext,
): Promise<void> {
  if (!isLoopbackAddress(request.socket.remoteAddress) || !isLoopbackHost(readHeader(request, "host"))) {
    sendError(response, 403, "Only this machine, through localhost, can use the local API proxy.");
    return;
  }
  if (!isSameOriginRequest(request)) {
    sendError(response, 403, "Only the page this dev server serves can use the local API proxy.");
    return;
  }
  const method = (request.method ?? "GET").toUpperCase();
  if (!PROXIED_METHODS.includes(method)) {
    response.setHeader("allow", PROXIED_METHODS.join(", "));
    sendError(response, 405, `Use ${PROXIED_METHODS.join(", ")}.`);
    return;
  }
  // Parsing resolves dot segments and protocol-relative paths, so the check sees the request's
  // real destination.
  let target: URL;
  try {
    target = new URL(pathAndQuery, apiOrigin);
  } catch {
    sendError(response, 400, "The API path is invalid.");
    return;
  }
  if (target.origin !== apiOrigin) {
    sendError(response, 400, "Only the local Binance API is forwarded.");
    return;
  }
  const body = method === "GET" ? undefined : await readBody(request);
  if (body === null) {
    sendError(response, 413, "Request bodies are limited to 1 MiB.");
    return;
  }
  let token: string;
  try {
    token = await readToken();
  } catch (error) {
    const message = error instanceof Error ? error.message : "The developer's access token is unavailable.";
    warnOnce(message);
    sendError(response, 503, message);
    return;
  }
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = readHeader(request, name);
    if (value) headers.set(name, value);
  }
  headers.set("authorization", `Bearer ${token}`);
  const abort = new AbortController();
  response.on("close", () => abort.abort());
  try {
    const apiResponse = await fetch(target, {
      method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      signal: abort.signal,
    });
    if (apiResponse.status === 401) {
      warnOnce(
        "The local API refused the developer's token (401). The `mainsequence` CLI session and the " +
          "API's MAINSEQUENCE_ENDPOINT must name the same backend.",
      );
    }
    const bytes = new Uint8Array(await apiResponse.arrayBuffer());
    response.statusCode = apiResponse.status;
    const contentType = apiResponse.headers.get("content-type");
    if (contentType) response.setHeader("content-type", contentType);
    response.setHeader("cache-control", "no-store");
    response.end(bytes);
  } catch {
    if (abort.signal.aborted) return;
    sendError(response, 502, `The local Binance API at ${apiOrigin} did not answer.`);
  }
}

function readApiOrigin(target: string): string {
  const url = new URL(target);
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) {
    throw new TypeError("The local API proxy target must be an HTTP(S) origin without credentials.");
  }
  return url.origin;
}

function onceEach(log: (message: string) => void): (message: string) => void {
  const logged = new Set<string>();
  return (message) => {
    if (logged.has(message)) return;
    logged.add(message);
    log(message);
  };
}

function readHeader(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function isLoopbackAddress(address: string | undefined): boolean {
  if (!address) return false;
  const ipv4 = address.startsWith("::ffff:") ? address.slice("::ffff:".length) : address;
  return address === "::1" || LOOPBACK_IPV4.test(ipv4);
}

/** A name that resolves to this machine. Another name here means DNS rebinding. */
function isLoopbackHost(host: string | undefined): boolean {
  if (!host) return false;
  let hostname: string;
  try {
    hostname = new URL(`http://${host}`).hostname;
  } catch {
    return false;
  }
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "[::1]" ||
    LOOPBACK_IPV4.test(hostname)
  );
}

/** Browsers mark requests another site makes; those never reach the API. */
function isSameOriginRequest(request: IncomingMessage): boolean {
  const site = readHeader(request, "sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = readHeader(request, "origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === readHeader(request, "host");
  } catch {
    return false;
  }
}

/** The body, or null when it exceeds the limit. */
async function readBody(request: IncomingMessage): Promise<Uint8Array | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = typeof chunk === "string" ? new TextEncoder().encode(chunk) : (chunk as Uint8Array);
    size += bytes.byteLength;
    if (size > MAX_REQUEST_BODY_BYTES) return null;
    chunks.push(bytes);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function sendError(response: ServerResponse, status: number, detail: string): void {
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  response.setHeader("cache-control", "no-store");
  response.end(JSON.stringify({ detail }));
}
