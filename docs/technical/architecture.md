# Architecture and contracts

Deploy the monitor and the ADR 0025 backend together. Main Sequence resolves the `binance` and `binance-usdm`
API releases for the site build. The site reads `/v1/project-state/configuration` on each market selection. The site requires the matching
`account_family` and `paper_environment=binance_demo` before it opens any form. Switching
markets discards the previous connection, form state and credentials. Only Spot has an Agent.
It discovers account, asset, bar, signal, portfolio and rebalance collections from the API.
Agent chat uses the returned Agent UID and Environment. Without an Agent the collections
are still usable. The site contains no exchange client, strategy producer or order form.
