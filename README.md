# Binance Connectors Monitor

Command Center operating surface for the Binance Connectors CodeRepository. It manages registered
Binance assets and accounts, market-cap Universe sources, materialized Universes, scheduled
market-cap signals, crypto-calendar rebalance rules, and quote-market portfolios.

## Documentation

- [Operator guide](docs/surfaces/index.md)
- [Architecture](docs/technical/architecture.md)
- [Local development](docs/technical/local-development.md)

The production artifact serves the Vite application at `/` and Docusaurus documentation at
`/docs/`.

## Commands

```bash
npm install
npm run check
npm run build
npm run test:e2e
```

Node.js 24 is required by the Command Center SDK documentation toolchain.

## License

Binance Connectors Monitor is licensed under the PolyForm Shield License 1.0.0. See
[LICENSE](LICENSE) for the complete terms.
