# Market-cap Universes

## Universe sources

A source records the reusable extraction policy: CoinLore provider, USD denomination, Top-N limit,
stablecoin exclusion, explicit excluded currency symbols, and enabled state. Explicit exclusions
are normalized to uppercase and applied before the final Top-N is selected. CoinLore is an input
provider only; the stored Universe contract is owned by this project.

Use **Preview** on a source detail to inspect the current extraction plan without changing Universe
membership.

The stablecoin switch uses the maintained connector list. Use **Excluded currency symbols** for
operator-selected additions such as `DOGE` or `XRP`; separate values with commas, spaces, or lines.

## Universes

A Universe links one enabled source to a durable ms-markets Asset Category. Membership consists of
base-currency Assets, not trading pairs. This keeps market-cap ranking independent from the quote
currency later selected by a portfolio.

Use **Plan refresh** to inspect a source run and **Refresh membership** to register missing base
currencies and materialize the category. Inactive Universes cannot be executed. The list supports
the backend-discovered activate, deactivate, and remove actions.
