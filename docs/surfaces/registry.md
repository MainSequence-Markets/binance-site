# Registry operations

## Assets

Asset registration is a persisted operation. Select one Binance asset class, enter exact provider
symbols, and run the plan before execution. The supported classes are spot, options, USD-M futures,
USD-M delivery futures, and COIN-M futures. A successful plan can be executed without re-entering
the request. The progress dialog polls the owned operation and shows each backend step.

The Asset list shows the canonical ms-markets UID together with Binance symbol, display symbol,
family, kind, and AssetType. A symbol such as `BTCUSDT` represents a tradable pair; a market-cap
Universe separately contains base-currency Assets such as BTC.

## Accounts

Accounts are registered by references to platform Secrets. The UI never receives or stores secret
values. Select the account family (`spot` or `usdm_futures`) and separate API-key and API-secret
Secret names. Registration runs the backend preflight before writing the account.

The account detail can refresh provider metadata and capture holdings. Holdings capture is strict:
all provider positions must resolve to registered assets before a snapshot is accepted.
