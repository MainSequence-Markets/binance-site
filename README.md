# Binance Connectors Monitor

Command Center site for registered instruments, accounts, holdings, daily bars,
application signals, rebalance rules and analytical portfolios. The authenticated API is
the selected `binance` (Spot) or `binance-usdm` (USD-M Futures) resource in `binance-connectors`. Its project configuration identifies
the requester, Environment, active price profile and Agent.

See [operator guide](docs/surfaces/index.md) and [local setup](docs/technical/local-development.md).
Use Node 24, `npm ci`, `npm run check`, `npm run test:e2e` and `npm run build`.
Browser tests use synthetic balances and collection responses. Discovery fixtures in
`tests/discovery.json` come from the backend's six collection routers.

## Managed account integration

The site uses `@dev-mainsequence/markets-connectors` 0.3.2 for account management,
holdings and paginated account pickers. Account actions follow the API's
`accounts` flags. The workspace keeps key entry inside the current user session.
Install from the public npm registry with `npm ci`. To upgrade, use
`npm install --save-exact @dev-mainsequence/markets-connectors@<version>`
and commit both package files after running
`npx command-center-sdk code-repository sync --path .`.

Spot and USD-M use separate deployments. The workspace reads the selected
release's flags after a market change. Only Spot advertises Agent key requests.

Run the additional browser suite with the Binance Python backend and its test
dependencies installed in its own virtual environment.

```sh
BINANCE_BACKEND_DIR=/path/to/binance-connectors npm run test:integration
```

The test builds a separate production-mode iframe, starts two loopback APIs
and uses the Binance routers and SDK request identity. The parent host, identity
service, brokerage responses and Markets persistence are fixtures. The tests
use synthetic keys and never call an exchange or Main Sequence release.

Run `npm run audit:dependencies` before pushing. See the [dependency checks](docs/technical/local-development.md#dependency-checks) for audit thresholds and documentation overrides.

## License

Binance Connectors Monitor is licensed under the PolyForm Shield License 1.0.0. See
[LICENSE](LICENSE) for the complete terms.
