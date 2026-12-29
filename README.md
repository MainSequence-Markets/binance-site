# Binance Connectors Monitor

Command Center site for registered instruments, accounts, holdings, daily bars,
application signals, rebalance rules and analytical portfolios. The authenticated API is
the selected `binance` (Spot) or `binance-usdm` (USD-M Futures) resource in `binance-connectors`. Its project configuration identifies
the requester, Environment, active price profile and Agent.

See [operator guide](docs/surfaces/index.md) and [local setup](docs/technical/local-development.md).
Use Node 24, `npm ci`, `npm run check`, `npm run test:e2e` and `npm run build`.
Browser tests use synthetic balances and collection responses. Discovery fixtures in
`tests/discovery.json` come from the backend's six collection routers.

## License

Binance Connectors Monitor is licensed under the PolyForm Shield License 1.0.0. See
[LICENSE](LICENSE) for the complete terms.
