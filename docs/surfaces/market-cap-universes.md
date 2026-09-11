# Market-cap Universes

## Universe sources

A source records the reusable extraction policy: CoinLore provider, USD denomination, top-N limit,
stablecoin exclusion, and enabled state. CoinLore is an input provider only; the stored Universe
contract is owned by this project.

Use **Preview** on a source detail to inspect the current extraction plan without changing Universe
membership.

## Universes

A Universe links one enabled source to a durable ms-markets Asset Category. Membership consists of
base-currency Assets, not trading pairs. This keeps market-cap ranking independent from the quote
currency later selected by a portfolio.

Use **Plan refresh** to inspect a source run and **Refresh membership** to register missing base
currencies and materialize the category. Inactive Universes cannot be executed. The list supports
the backend-discovered activate, deactivate, and remove actions.
