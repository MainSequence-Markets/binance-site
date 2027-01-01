# Local development and verification

Use Node.js 24 and install dependencies from the repository root:

```bash
npm install
npm run dev
```

Start the Binance FastAPI on the non-Django development port. Its request identity checks every
request's Bearer token against the backend at `MAINSEQUENCE_ENDPOINT`, so give it the backend of
your `mainsequence login` session:

```bash
MAINSEQUENCE_ENDPOINT=http://local-backend:8000 uv run uvicorn api.app.main:app --host 127.0.0.1 --port 8321
```

For USD-M, run the second entry point alongside Spot in a separate terminal.

```bash
BINANCE_CONNECTORS_ACCOUNT_FAMILY=usdm MAINSEQUENCE_ENDPOINT=http://local-backend:8000 uv run uvicorn api.usdm.main:app --host 127.0.0.1 --port 8322
```

The USD-M proxy uses `/__binance_usdm_api__` and `VITE_USDM_API_BASE_URL` (default
`http://127.0.0.1:8322`). In development the Spot page sends its API requests to its own Vite dev server under
`/__binance_api__`. The dev server's local API proxy (`vite.local-api-proxy.ts`) forwards them to
`VITE_API_BASE_URL` (default `http://127.0.0.1:8321`) with `Authorization: Bearer` set to your
current Main Sequence access token. It asks the `mainsequence` CLI for that token
(`mainsequence --json auth token`) and asks again shortly before it expires; development-backend
tokens last five minutes. The page never holds the token, and no build contains it.

- The CLI must be signed in to the same backend as the API's `MAINSEQUENCE_ENDPOINT`. Otherwise the
  API answers 401 and the dev server logs why.
- Set `MAINSEQUENCE_CLI` in the dev server's environment when `mainsequence` is not on `PATH`, for
  example to the Binance Connectors repository's `.venv/bin/mainsequence`. Without a usable CLI
  session the proxy answers 503.
- The proxy forwards only same-origin requests from this machine through a localhost name, and only
  `Accept` and `Content-Type` from the page. Requests from other sites, other computers or other
  host names get 403, so nothing else can act as you through the dev server.

The Binance Connectors repository's VS Code compound **Local: Binance API + monitor** starts both
processes with these settings.

Before publishing a change, run:

```bash
npm run check
npm run build
npm run test:e2e
BINANCE_BACKEND_DIR=/path/to/binance-connectors npm run test:integration
```

`npm run check` audits consumer CSS against the installed Command Center theme contract and runs
TypeScript, including the dev server's local API proxy. `npm run build` produces both the Vite
application and `/docs/` Docusaurus artifact. The browser suite must exercise the production
artifact with mocked API contracts and verify a nested documentation route. The same run tests the
local API proxy against a stand-in API: the developer token it adds, the identity headers it drops,
the requests it refuses, and token renewal through the CLI.

The integration suite runs the production-mode site in a test Command Center
iframe. Both API processes use the installed Binance backend's own routers and
SDK identity middleware. A local identity service, synthetic accounts, balances
and holdings replace the hosted dependencies. Use the backend's test environment
with Uvicorn installed. No login, API keys or running releases are needed.

## Dependency checks

Run `npm ci` and `npm run audit:dependencies` with Node 24 before pushing.
The same checks run on pull requests, pushes to main and weekly. High or
critical findings in production dependencies fail the audit. The full audit
also fails on critical findings in build tools. Review the remaining warnings
with `npm audit`.

The documentation build uses the Command Center SDK's scoped overrides for
Docusaurus's `tinypool` and SockJS's `websocket-driver`. Remove each override
when its parent accepts a patched version. Verify the lockfile with a clean
install, the audits, `npm run test:e2e` and `npm run build`. Keep development
servers on loopback.
