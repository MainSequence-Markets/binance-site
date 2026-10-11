# Signals and portfolios

Signals select an unlocked Derived Universe and automatically consume the Binance connector's
single canonical market-cap dataset. Operators never enter a market-cap MetaTable UID.

Portfolios select a reusable Binance bars configuration. That domain resource resolves the shared
bars TimeIndexMetaTable internally, matching the Alpaca control-surface pattern and keeping physical
table UIDs out of user forms and stored portfolio configuration.

## Scheduled runs

The connector runs every signal on one shared signal Job and every portfolio on one shared
portfolio Job. Both are declared in the connector's workflow file, which also sets their daily
schedule (signals at 00:30 UTC, portfolios at 02:00 UTC) and their compute. The forms therefore ask
only whether the configuration is included in its Job's scheduled run.

The detail pages show the shared Job's schedule read-only. **Pause** leaves a configuration out of
the scheduled run, and **Resume** includes it again. **Run now** starts one run at any time. A
configuration created before the connector's push has created the Jobs reads **Awaiting workflow
push**, and its Job "Created by the binance-connectors push", until that push.

The **Recent JobRuns** table lists the configuration's runs with their status and, for a failed
run, the failure the connector recorded. A portfolio also shows the Portfolio its Job maintains,
once the first run has created it.

## Market-cap signals

A signal configuration combines an unlocked Derived Universe, weighting method and forward-fill
bound. The backend resolves the one canonical market-cap dataset. Running the signal publishes a
timestamped normalized weight matrix keyed by the Derived Universe's target Assets.

The detail view monitors latest weights and JobRuns and provides run, pause or resume, and
reconcile controls.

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
