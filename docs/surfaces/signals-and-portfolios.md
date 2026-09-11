# Signals and portfolios

Signals select an active Universe and automatically consume the Binance connector's single
canonical market-cap dataset. Operators never enter a market-cap MetaTable UID.

Portfolios select a reusable Binance bars configuration. That domain resource resolves the shared
bars TimeIndexMetaTable internally, matching the Alpaca control-surface pattern and keeping physical
table UIDs out of user forms and stored portfolio configuration.

## Market-cap signals

A signal configuration combines an active Universe, weighting method, forward-fill bound, and a
Main Sequence Job schedule. The backend resolves the one canonical market-cap dataset. Running the
signal publishes a timestamped normalized weight matrix keyed by base-currency Asset.

The detail view monitors latest weights and JobRuns and provides run, pause, and reconcile controls.

## Rebalance rules

Rebalance configurations use `calendar_event_signal` with the `CRYPTO_24_7` calendar. Choose the
market open or close event, an offset, and either every-session or weekly cadence. The rule owns
timing only; the signal owns market-cap weights.

## Portfolios

A portfolio links the signal, a Binance bars configuration, a rebalance rule, and valuation quote
Asset. This is where base-currency weights are transformed into tradable quote markets—for example,
BTC becomes BTC/USDT when USDT is the valuation quote.

Run **Preflight** before execution to validate all relationships, prices, and valuation inputs. A
portfolio JobRun is polled through the owned `/v1/operations/job-runs/{uid}` endpoint until it reaches
a terminal status. The backend currently exposes configuration and JobRun monitoring; canonical
portfolio value history and performance are not claimed by this UI.
