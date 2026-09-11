---
slug: /
---

# Application surfaces

The Binance Connectors monitor is an operator surface for the project API. It follows the same
collection, detail, preflight, progress, and JobRun conventions as the Alpaca Connectors site while
preserving Binance-specific asset identity and market-cap portfolio semantics.

The workflow is intentionally staged:

1. register exact Binance instruments and credential-safe accounts;
2. configure a market-cap Universe source and materialize a base-currency Universe;
3. publish market-cap weights for that Universe;
4. define a crypto-calendar rebalance rule;
5. build and run a portfolio that transforms base currencies into Binance quote-market assets.

See [Registry operations](registry.md), [Market-cap Universes](market-cap-universes.md), and
[Signals and portfolios](signals-and-portfolios.md) for the operator workflows.
