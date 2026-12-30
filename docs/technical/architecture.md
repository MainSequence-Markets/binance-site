# Architecture and contracts

Deploy the monitor and the ADR 0025 backend together. Main Sequence resolves the `binance` and `binance-usdm`
API releases for the site build. The site reads `/v1/project-state/configuration` on each market selection. The site requires the matching
`account_family` and `paper_environment=binance_demo` before it opens any form. Switching
markets discards the previous connection, form state and credentials. Only Spot has an Agent.
It discovers account, asset, bar, signal, portfolio and rebalance collections from the API.
Agent chat uses the returned Agent UID and Environment. Without an Agent the collections
are still usable. The site contains no exchange client, strategy producer or order form.

The iframe SDK uses the approved parent origins in `VITE_COMMAND_CENTER_ORIGINS`
and falls back to `VITE_COMMAND_CENTER_ORIGIN` on older platforms. The Spot and
USD-M integration tests embed the site from the second approved origin.

## Shared accounts

The TypeScript connector package supplies market selection, account forms, review,
editing, key rotation and removal, deletion review, holdings and sync. The monitor
provides the release binding, Demo and Live labels, balance formatting and selects the shared
managed broker capability mapping. An explicit account capability object takes precedence.
USD-M disables Agent key requests regardless of the advertised capabilities.

User or market changes discard the account session and cancel outstanding reads.
Only a GET with an explicit retryable dependency startup error can be replayed.
A write with an uncertain result must be checked against the account list.
