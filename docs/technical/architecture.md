# Architecture and contracts

## Application boundary

This repository is the static Command Center application. Business logic remains in the Binance
Connectors FastAPI and reusable Python modules. The UI does not call CoinLore or Binance directly.

Production transport uses `createStaticSiteIframeClient` on channel
`mainsequence.binance-connectors`. Every API request is root-relative and is delegated through
`fetchFastApi` using the exact FastAPI ResourceRelease UID configured at build time. Direct API
access is available only in Vite development and E2E modes.

Required production variables:

- `VITE_FASTAPI_RESOURCE_RELEASE_UID`: exact Binance FastAPI ResourceRelease UID. The Static Site
  workflow supplies `fbe07186-0491-44a6-8507-756226300475` at build time;
- `VITE_COMMAND_CENTER_ORIGIN`: exact Command Center origin injected by the platform.

Optional local variable:

- `VITE_API_BASE_URL`: local FastAPI origin; defaults to `http://127.0.0.1:8321`.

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

Account forms send Secret names only. Production authentication is delegated by Command Center and
the FastAPI release owns authorization. The monitor does not persist tokens or credentials in local
storage. Production fails closed when the release UID or Command Center origin is missing.

## Deployment linkage

The backend FastAPI workflow and this Static Site workflow both enable automatic deployment. The
site delegates API requests to the stable FastAPI ResourceRelease UID above; backend promotions
therefore update the serving API revision without requiring the site to be rebuilt. The site itself
rebuilds on every synchronized frontend commit.
