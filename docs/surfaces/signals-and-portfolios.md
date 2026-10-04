# Signals and portfolios

Signals select an unlocked Derived Universe and automatically consume the Binance connector's
single canonical market-cap dataset. Operators never enter a market-cap MetaTable UID.

Portfolios select a reusable Binance bars configuration. That domain resource resolves the shared
bars TimeIndexMetaTable internally, matching the Alpaca control-surface pattern and keeping physical
table UIDs out of user forms and stored portfolio configuration.

## Market-cap signals

A signal configuration combines an unlocked Derived Universe, weighting method, forward-fill
bound, and a Main Sequence Job schedule. The backend resolves the one canonical market-cap
dataset. Running the signal publishes a timestamped normalized weight matrix keyed by the Derived
Universe's target Assets.

The detail view monitors latest weights and JobRuns and provides run, pause, and reconcile controls.

## Rebalance rules

Rebalance configurations use `calendar_event_signal` with the `CRYPTO_24_7` calendar. Choose the
market open or close event, an offset, and either every-session or weekly cadence. The rule owns
timing only; the signal owns market-cap weights.

## Portfolios

A portfolio links the signal, a Binance bars configuration, a rebalance rule, and a valuation
quote Asset. It does not choose an exposure type: the signal's Derived Universe owns the held-Asset
kind.

- A base-currency Derived Universe keeps currencies as the held Assets and values them through
  direct quote pairs such as BTC/USDT.
- A USD-M perpetual Derived Universe already contains the eligible registered Futures and their
  source-currency mappings. A portfolio using it requires a positive initial NAV and the same quote
  Asset configured by the bridge.

The Futures bridge never asks for table UIDs. Preflight resolves the Future-keyed signal,
registered contract terms, the canonical `BinancePerpetualFundingRateTS` dataset, stored funding
coverage, and Future bars automatically. Funding is mandatory for USD-M perpetual portfolios.

Run **Preflight** before execution. It verifies the bridge mappings, contract terms, prices,
funding coverage, and quantity-sizing prerequisites. **Run now** submits work only after those
checks pass, then the detail page follows the JobRun to completion.
