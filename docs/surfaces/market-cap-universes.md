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
currencies and materialize the category. Locked Universes cannot be executed.

The list also exposes the backend-discovered **Populate assets** action. Its **Execute population**
option is enabled by default: confirmation registers any missing base-currency Assets, replaces the
linked Asset Category membership, and publishes the same market-cap observations. Clear that option
to perform a read-only plan instead. A newly created Universe showing zero assets is registered but
has not yet completed an executing population Run.

The list exposes backend-discovered **Lock**, **Unlock**, and **Remove** actions. The monitor reads
`is_locked` directly: an unlocked Universe can run **Populate assets** or **Lock**, while a locked
Universe keeps its existing membership and offers **Unlock**. Locking does not delete membership,
observations, configurations, results, or Job definitions.
