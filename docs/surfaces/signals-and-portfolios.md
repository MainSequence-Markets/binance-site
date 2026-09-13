# Signals and portfolios

Signals select an unlocked Universe and automatically consume the Binance connector's single
canonical market-cap dataset. Operators never enter a market-cap MetaTable UID.

Portfolios select a reusable Binance bars configuration. That domain resource resolves the shared
bars TimeIndexMetaTable internally, matching the Alpaca control-surface pattern and keeping physical
table UIDs out of user forms and stored portfolio configuration.

## Market-cap signals

A signal configuration combines an unlocked Universe, weighting method, forward-fill bound, and a
Main Sequence Job schedule. The backend resolves the one canonical market-cap dataset. Running the
signal publishes a timestamped normalized weight matrix keyed by base-currency Asset.

The detail view monitors latest weights and JobRuns and provides run, pause, and reconcile controls.

## Rebalance rules

Rebalance configurations use `calendar_event_signal` with the `CRYPTO_24_7` calendar. Choose the
market open or close event, an offset, and either every-session or weekly cadence. The rule owns
timing only; the signal owns market-cap weights.

## Portfolios

A portfolio links the signal, a Binance bars configuration, a rebalance rule, a valuation quote
Asset, and an explicit exposure type:

- `spot_currency` keeps the signal's base-currency Assets as the held Assets and values them through
  direct quote pairs such as BTC/USDT.
- `usdm_perpetual` maps each currency to exactly one registered, active, linear Binance USD-M
  perpetual Future such as `BTC/USDT__BINANCE_FUTURES`. It requires a positive initial NAV.

The futures choice never asks for table UIDs. Preflight resolves the derived Future-keyed signal,
registered contract terms, the canonical `BinancePerpetualFundingRateTS` dataset, stored funding
coverage, and Future bars automatically. Funding is mandatory for USD-M perpetual portfolios.

The current released `ms-markets` package provides the authoritative position ledger, cash-flow
models, valuation, and projections, but not the coordinated target-weight execution simulation that
emits signed quantities. The API therefore accepts and fully preflights futures configurations but
marks execution blocked until that upstream capability is released. It does not infer quantities
from portfolio weights.

Run **Preflight** before execution. A JobRun is submitted only when preflight is allowed and is
polled through `/v1/operations/job-runs/{uid}` until terminal. Spot portfolio behavior remains
unchanged.
