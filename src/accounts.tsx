import {
  AccountWorkspace,
  type AccountPresentation,
  managedBrokerCapabilities,
  type ManagedAccountOptions,
} from "@dev-mainsequence/markets-connectors";
import type { ApiTransport, Market } from "./api";

const futuresRestrictions = ["key_requests"] as const;
const environments = { paper: "Binance Demo (paper)", live: "Live" };

function formatTime(value: unknown): string {
  if (typeof value !== "string" || !value) return "Never";
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.valueOf()) ? value : timestamp.toLocaleString();
}

function formatValue(value: unknown, currency?: string | null) {
  if (value == null || value === "" || !Number.isFinite(Number(value)))
    return "—";
  const amount = Number(value);
  if (!currency) return new Intl.NumberFormat().format(amount);
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return new Intl.NumberFormat().format(amount) + " " + currency;
  }
}

const presentation: AccountPresentation = {
  environments,
  environment: (account) =>
    account.is_paper ? environments.paper : environments.live,
  formatTime,
  access: (row) => (row.credentials_stored ? "Stored encrypted" : "Removed"),
  metrics: (account) =>
    (["equity", "cash", "buying_power"] as const).map((key) => ({
      key,
      label: { equity: "Equity", cash: "Cash", buying_power: "Buying power" }[
        key
      ],
      value: String(account[key] ?? "—"),
      display: formatValue(account[key], account.currency),
    })),
  summary: (row) =>
    row.credential_source === "none"
      ? []
      : [
          {
            key: "credentials",
            label: "Credentials",
            value:
              row.credential_source === "imported" ? "Imported" : "Managed",
          },
          {
            key: "storage",
            label: "Keys",
            value: row.credentials_stored
              ? "Stored encrypted"
              : "Removed. Edit to restore access for scheduled runs.",
          },
          {
            key: "updated",
            label: "Credentials updated",
            value: formatTime(row.credentials_updated_at),
          },
        ],
};

function managed(provider: string, market: Market): ManagedAccountOptions {
  return {
    paperLabel: environments.paper,
    liveLabel: environments.live,
    rejectedCode: "binance_credentials_rejected",
    help: (
      <p className="form-note">
        Use keys for {provider} and the selected environment.{" "}
        {market === "usdm"
          ? "Use one-way mode with single-asset USDT collateral and read access to the paired Spot account."
          : "Choose Binance Demo for simulated Spot balances."}{" "}
        Create paper keys in{" "}
        <a
          href="https://demo.binance.com/en/my/settings/api-management"
          target="_blank"
          rel="noopener noreferrer"
        >
          Binance Demo API Management
        </a>
        . Enter keys only in this form. Never send them to the agent.
      </p>
    ),
    review: (summary) => {
      const ids =
        "binance_asset_ids_to_register" in summary &&
        summary.binance_asset_ids_to_register;
      return Array.isArray(ids) && ids.length ? (
        <p>Binance assets to register · {ids.join(", ")}</p>
      ) : null;
    },
  };
}

export function AccountsPage({
  market,
  transport,
  sessionKey,
}: {
  market: Market;
  transport: ApiTransport;
  sessionKey: string;
}) {
  const provider = market === "spot" ? "Binance Spot" : "Binance USD-M Futures";
  return (
    <AccountWorkspace
      sessionKey={sessionKey}
      provider={provider}
      transport={transport}
      legacyCapabilities={managedBrokerCapabilities}
      disabled={market === "usdm" ? futuresRestrictions : undefined}
      managed={managed(provider, market)}
      presentation={presentation}
    />
  );
}
