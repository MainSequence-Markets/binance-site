# Architecture and contracts

## Application boundary

This repository is the static Command Center application. Business logic remains in the Binance
Connectors FastAPI and reusable Python modules. The UI does not call CoinLore or Binance directly.

Production transport uses `createStaticSiteIframeClient` on channel
`mainsequence.binance-connectors`. Every API request is root-relative and is delegated through
`fetchFastApi` using the exact FastAPI ResourceRelease UID configured at build time. In Vite
development the page instead calls its dev server's local API proxy under `/__binance_api__`, and
E2E builds call the mocked API origin directly; no other build calls the API directly.

Required production variables:

- `VITE_FASTAPI_RESOURCE_RELEASE_UID`: exact Binance FastAPI ResourceRelease UID. The static-site
  workflow (`api_version: "2.3.0"`, `kind: static_site`) names the API instead of pinning its UID,
  `{resource_release: {repository: binance-connectors, key: binance-connectors-api}}`, and the
  platform resolves it in the site's Environment at every build, rebuilding the site when the API
  is re-created;
- `VITE_COMMAND_CENTER_ORIGIN`: exact Command Center origin injected by the platform.

Optional local variables:

- `VITE_API_BASE_URL`: local FastAPI origin that the development proxy forwards to and that E2E
  builds call; defaults to `http://127.0.0.1:8321`;
- `MAINSEQUENCE_CLI`: the `mainsequence` executable the development proxy asks for the developer's
  access token, when it is not on `PATH` (a dev server environment variable, not a Vite one).

## Startup readiness

The router and resource views remain unmounted until the delegated transport can read
`/v1/project-state/configuration`. That request proves both the FastAPI runtime and the Binance
data-model attachments are usable; `/health` alone is only a liveness check. The application uses
the Command Center SDK viewport status screen while connecting or retrying, and retries transient
failures every 30 seconds until the API and its data models become ready. Non-retryable authorization
or release errors offer an explicit startup retry. A later
runtime interruption returns the application to the readiness gate instead of leaking a resource
request error into the active view.

## Resource model

Canonical collection and discovery endpoints are rendered with Command Center SDK resource
adapters and `ResourceListPage`. Detail pages use `ResourceDetailShell` and `EntitySummary`.
Selectors use `ResourcePicker`. Long-running asset operations and Main Sequence JobRuns use their
owned status endpoints and never infer completion from the submission response.

## Security

Account forms send Secret names only. The Binance FastAPI authenticates every request with the
Main Sequence SDK request identity and owns authorization. In production, Command Center delegates
authentication: `fetchFastApi` adds the delegated Bearer credential, and the platform forwards a
signed caller assertion to the release. In Vite development the dev server's local API proxy adds
the developer's own access token, minted by the `mainsequence` CLI, to same-origin requests from
this machine (see [Local development](local-development.md)). The page never holds a token, and the
monitor does not persist tokens or credentials in local storage. Production fails closed when the
release UID or Command Center origin is missing.

## Deployment linkage

The backend FastAPI workflow and this Static Site workflow both enable automatic deployment. The
site delegates API requests to the stable FastAPI ResourceRelease UID above; backend promotions
therefore update the serving API revision without requiring the site to be rebuilt. The site itself
rebuilds on every synchronized frontend commit.
