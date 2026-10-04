# Asset Universes

## Universes

A Universe is the single operator-owned resource for market-cap selection and durable ms-markets Asset Category membership. Its creation form collects the name, USD Top-N limit, stablecoin policy, and explicit excluded currency symbols in one operation. Explicit exclusions are normalized to uppercase and applied before the final Top-N is selected.

CoinLore is the current extraction provider, but its source record is internal persistence. The monitor does not expose a second source page, source picker, or source identifier. Membership consists of base-currency Assets rather than trading pairs, keeping market-cap ranking independent from the quote currency later selected by a portfolio.

Use **Plan refresh** to inspect a run and **Refresh membership** to register missing base currencies and materialize the category. Locked Universes cannot be executed.

The list also exposes the backend-discovered **Populate assets** action. Its **Execute population** option is enabled by default: confirmation registers any missing base-currency Assets, replaces the linked Asset Category membership, and publishes the same market-cap observations. Clear that option to perform a read-only plan instead. A newly created Universe showing zero assets is registered but has not yet completed an executing population Run.

The list exposes backend-discovered **Lock**, **Unlock**, and **Remove** actions. The monitor reads `is_locked` directly: an unlocked Universe can run **Populate assets** or **Lock**, while a locked Universe keeps its existing membership and offers **Unlock**. Locking does not delete membership, observations, configurations, results, or Job definitions.

## Stablecoins

The list always includes one canonical **Stablecoins** Universe once the API is ready. Open it to maintain the quote symbols available to Futures and portfolio forms. Saving registers any missing symbols as currency Assets and replaces the Universe membership. The API preserves any non-empty user-maintained membership across restarts.

The Stablecoins Universe has no market-cap refresh action and cannot be removed or selected as a ranked source. Lock it to prevent edits. The quote-asset pickers read only this membership, so adding or removing a symbol here directly controls the choices users see.

## Derived Universes

A Derived Universe is the tracked bridge between ranked currencies and the Assets used by signals
and portfolios. Open **Derived Universes**, choose an unlocked source Universe, then choose either
base currencies or Binance USD-M perpetual Futures as the target.

For a Futures bridge, also choose the quote Asset, such as USDT, from the registered currency
identities rather than the Binance-instrument list. There is no second size input: the source
Universe defines the candidate currencies. The bridge queries Binance USD-M exchange metadata and
keeps every source member with a currently `TRADING` `PERPETUAL` whose quote and margin asset both
match the selected quote. Ineligible source members are reported and are never replaced by
lower-ranked currencies outside the source Universe.

Use **Plan bridge** to inspect the proposed targets without writing membership. Use
**Materialize** to replace the target Asset Category and store the active currency-to-Future
mappings. The detail page shows both the resulting target Assets and the mapping evidence. Lock a
Derived Universe to prevent further materialization while retaining its current mappings.
