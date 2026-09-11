# Local development and verification

Use Node.js 24 and install dependencies from the repository root:

```bash
npm install
npm run dev
```

Start the Binance FastAPI on the non-Django development port with `uv run uvicorn api.app.main:app --host 127.0.0.1 --port 8321`.

The application calls `http://127.0.0.1:8321` by default in development. Override it with
`VITE_API_BASE_URL` when the local FastAPI uses another origin.

Before publishing a change, run:

```bash
npm run check
npm run build
npm run test:e2e
```

`npm run check` audits consumer CSS against the installed Command Center theme contract and runs
TypeScript. `npm run build` produces both the Vite application and `/docs/` Docusaurus artifact.
The browser suite must exercise the production artifact with mocked API contracts and verify a
nested documentation route.
