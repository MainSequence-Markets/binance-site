import {
  createHttpResourceAdapter,
  defineResourceApplication,
  type ResourceHttpClient,
  type ResourceHttpRequest,
} from "@dev-mainsequence/command-center-sdk/resource";
import {
  ResourceIconLabelCell,
  ResourceListPage,
  ResourceStatusCell,
  type ResourceDiscoveredRowAction,
} from "@dev-mainsequence/command-center-sdk/views";
import {
  Boxes,
  CalendarClock,
  CircleDollarSign,
  Database,
  GitBranch,
  PackageSearch,
  RadioTower,
  WalletCards,
} from "lucide-react";
import { useMemo } from "react";

import {
  API_ENDPOINTS,
  formatDate,
  lifecycleLabel,
  lifecycleTone,
  type Account,
  type ApiTransport,
  type Asset,
  type BarConfiguration,
  type DerivedUniverse,
  type PortfolioConfiguration,
  type RebalanceConfiguration,
  type ResourceCollection,
  type SignalConfiguration,
  type Universe,
} from "./api";

function withQuery(path: string, query?: Readonly<Record<string, unknown>>): string {
  const parameters = new URLSearchParams();
  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") parameters.set(key, String(value));
  });
  const suffix = parameters.toString();
  return suffix ? `${path}?${suffix}` : path;
}

function createResourceHttpClient(transport: ApiTransport): ResourceHttpClient {
  return {
    request<Response>({ method, path, query, body, signal }: ResourceHttpRequest) {
      return transport.request<Response>(withQuery(path, query), {
        method,
        signal,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    },
  };
}

function adapter<T>(
  transport: ApiTransport,
  list: string,
  discovery: string,
  detail: (uid: string) => string,
  defaultOrdering: string,
) {
  return createHttpResourceAdapter<T, string, ResourceCollection<T>>({
    client: createResourceHttpClient(transport),
    endpoints: { list, discovery, detail },
    serializeListQuery: ({ pageIndex, pageSize, search, sort, filters }) => ({
      limit: pageSize,
      offset: pageIndex * pageSize,
      search,
      ...filters,
      ordering: sort?.[0]
        ? `${sort[0].direction === "descending" ? "-" : ""}${sort[0].key}`
        : defaultOrdering,
    }),
    normalizeList: (response) => ({ items: response.items, pageInfo: response.pageInfo }),
  });
}

interface ListProps<T> {
  transport: ApiTransport;
  refreshKey: number;
  onCreate: () => void;
  onOpen: (item: T) => void;
}

const universeRowActions: readonly ResourceDiscoveredRowAction<Universe>[] = [
  { id: "run", actionId: "run", label: "Populate assets", disabled: (item) => item.is_locked || item.source_kind === "stablecoins" },
  { id: "lock", actionId: "lock", label: "Lock", disabled: (item) => item.is_locked },
  { id: "unlock", actionId: "unlock", label: "Unlock", disabled: (item) => !item.is_locked },
  { id: "remove", actionId: "remove", label: "Remove", tone: "danger", disabled: (item) => item.source_kind === "stablecoins" },
];

export function AssetsList({ transport, refreshKey, onCreate, onOpen }: ListProps<Asset>) {
  const definition = useMemo(() => defineResourceApplication({
    id: "binance-assets",
    label: "Registered Binance assets",
    itemLabel: "asset",
    description: "Spot, option, USD-M and COIN-M instruments registered into canonical ms-markets Asset identity.",
    getId: (item: Asset) => item.uid,
    adapter: adapter<Asset>(transport, API_ENDPOINTS.assets, API_ENDPOINTS.assetDiscovery, (uid) => `${API_ENDPOINTS.assets}/${encodeURIComponent(uid)}`, "binance_symbol"),
    columns: [
      { id: "symbol", header: "Instrument", sortableKey: "binance_symbol", getValue: (item) => item.binance_symbol, renderCell: (item) => <ResourceIconLabelCell icon={<PackageSearch size={17} />} label={item.display_symbol ?? item.binance_symbol} meta={item.binance_symbol} /> },
      { id: "family", header: "Family", getValue: (item) => item.asset_family },
      { id: "kind", header: "Kind", getValue: (item) => item.asset_kind },
      { id: "type", header: "Asset type", getValue: (item) => item.asset_type },
      { id: "status", header: "Status", getValue: (item) => item.status, renderCell: (item) => <ResourceStatusCell label={item.status ?? "Registered"} tone="success" /> },
      { id: "last-seen", header: "Last seen", getValue: (item) => formatDate(item.last_seen_at) },
    ],
  }), [transport]);
  return <ResourceListPage definition={definition} pageSize={25} refreshable refreshKey={refreshKey} searchable searchPlaceholder="Search symbol, identifier, or asset type" primaryActions={[{ id: "register", label: "Register assets", tone: "primary", onSelect: onCreate }]} onRowActivate={onOpen} />;
}

export function AccountsList({ transport, refreshKey, onCreate, onOpen }: ListProps<Account>) {
  const definition = useMemo(() => defineResourceApplication({
    id: "binance-accounts",
    label: "Binance accounts",
    itemLabel: "account",
    description: "Credential-safe account registrations for spot and USD-M futures workflows.",
    getId: (item: Account) => item.uid,
    adapter: adapter<Account>(transport, API_ENDPOINTS.accounts, API_ENDPOINTS.accountDiscovery, (uid) => `${API_ENDPOINTS.accounts}/${encodeURIComponent(uid)}`, "account_name"),
    columns: [
      { id: "account", header: "Account", sortableKey: "account_name", getValue: (item) => item.account_name, renderCell: (item) => <ResourceIconLabelCell icon={<WalletCards size={17} />} label={item.account_name} meta={item.unique_identifier} /> },
      { id: "family", header: "Family", getValue: (item) => item.account_family },
      { id: "active", header: "Status", getValue: (item) => item.account_is_active, renderCell: (item) => <ResourceStatusCell label={item.account_is_active ? "Active" : "Inactive"} tone={item.account_is_active ? "success" : "neutral"} /> },
      { id: "trading", header: "Trading", getValue: (item) => item.can_trade, renderCell: (item) => <ResourceStatusCell label={item.can_trade === false ? "Blocked" : item.can_trade ? "Enabled" : "Unknown"} tone={item.can_trade ? "success" : "neutral"} /> },
      { id: "snapshot", header: "Last refresh", getValue: (item) => formatDate(item.snapshot_time) },
    ],
  }), [transport]);
  return <ResourceListPage definition={definition} pageSize={25} refreshable refreshKey={refreshKey} searchable searchPlaceholder="Search account name or identifier" primaryActions={[{ id: "register", label: "Register account", tone: "primary", onSelect: onCreate }]} onRowActivate={onOpen} />;
}

export function BarsList({ transport, refreshKey, onCreate, onOpen }: ListProps<BarConfiguration>) {
  const definition = useMemo(() => defineResourceApplication({
    id: "binance-bar-configurations",
    label: "Binance bar configurations",
    itemLabel: "bars configuration",
    description: "Reusable Binance price-data profiles. Each profile resolves its shared TimeIndexMetaTable internally.",
    getId: (item: BarConfiguration) => item.uid,
    adapter: adapter<BarConfiguration>(transport, API_ENDPOINTS.barConfigurations, API_ENDPOINTS.barConfigurationDiscovery, (uid) => `${API_ENDPOINTS.barConfigurations}/${encodeURIComponent(uid)}`, "name"),
    columns: [
      { id: "name", header: "Configuration", sortableKey: "name", getValue: (item) => item.name, renderCell: (item) => <ResourceIconLabelCell icon={<Database size={17} />} label={item.name} meta={`${item.bar_kind.replace("_", " ")} · ${item.frequency_id}`} /> },
      { id: "kind", header: "Bar kind", getValue: (item) => item.bar_kind.replace("_", " ") },
      { id: "frequency", header: "Frequency", sortableKey: "frequency_id", getValue: (item) => item.frequency_id },
      { id: "enabled", header: "Status", getValue: (item) => item.enabled, renderCell: (item) => <ResourceStatusCell label={item.enabled ? "Enabled" : "Disabled"} tone={item.enabled ? "success" : "neutral"} /> },
      { id: "updated", header: "Updated", getValue: (item) => formatDate(item.updated_at) },
    ],
  }), [transport]);
  return <ResourceListPage definition={definition} pageSize={25} refreshable refreshKey={refreshKey} searchable searchPlaceholder="Search bars configurations" primaryActions={[{ id: "create", label: "New bars configuration", tone: "primary", onSelect: onCreate }]} onRowActivate={onOpen} />;
}

export function UniversesList({ transport, refreshKey, onCreate, onOpen }: ListProps<Universe>) {
  const definition = useMemo(() => defineResourceApplication({
    id: "binance-universes",
    label: "Binance asset universes",
    itemLabel: "universe",
    description: "Market-cap Universes plus the user-maintained Stablecoins Universe used by quote-asset pickers.",
    getId: (item: Universe) => item.uid,
    adapter: adapter<Universe>(transport, API_ENDPOINTS.universes, API_ENDPOINTS.universeDiscovery, (uid) => `${API_ENDPOINTS.universes}/${encodeURIComponent(uid)}`, "display_name"),
    columns: [
      { id: "name", header: "Universe", sortableKey: "display_name", getValue: (item) => item.display_name, renderCell: (item) => <ResourceIconLabelCell icon={<Boxes size={17} />} label={item.display_name} meta={item.source_kind === "stablecoins" ? "User-maintained quote assets" : item.provider + " · top " + String(item.top_n)} /> },
      { id: "assets", header: "Assets", getValue: (item) => item.asset_count },
      { id: "denomination", header: "Source", getValue: (item) => item.source_kind === "stablecoins" ? "Manual membership" : item.denomination + " market cap" },
      { id: "locked", header: "Status", getValue: (item) => item.is_locked, renderCell: (item) => <ResourceStatusCell label={item.is_locked ? "Locked" : "Unlocked"} tone={item.is_locked ? "neutral" : "success"} /> },
      { id: "updated", header: "Updated", getValue: (item) => formatDate(item.updated_at) },
    ],
  }), [transport]);
  return <ResourceListPage definition={definition} discoveredRowActions={universeRowActions} pageSize={25} refreshable refreshKey={refreshKey} searchable searchPlaceholder="Search Universe or provider" primaryActions={[{ id: "create", label: "Create universe", tone: "primary", onSelect: onCreate }]} onRowActivate={onOpen} />;
}

export function DerivedUniversesList({ transport, refreshKey, onCreate, onOpen }: ListProps<DerivedUniverse>) {
  const definition = useMemo(() => defineResourceApplication({
    id: "binance-derived-universes",
    label: "Derived Universes",
    itemLabel: "derived universe",
    description: "Tracked bridges from ranked currency Universes to the exact currency or Binance USD-M perpetual Assets used downstream.",
    getId: (item: DerivedUniverse) => item.uid,
    adapter: adapter<DerivedUniverse>(transport, API_ENDPOINTS.derivedUniverses, API_ENDPOINTS.derivedUniverseDiscovery, (uid) => `${API_ENDPOINTS.derivedUniverses}/${encodeURIComponent(uid)}`, "name"),
    columns: [
      { id: "name", header: "Derived Universe", sortableKey: "name", getValue: (item) => item.name, renderCell: (item) => <ResourceIconLabelCell icon={<GitBranch size={17} />} label={item.display_name} meta={item.target_type === "usdm_perpetual" ? "USD-M perpetual Futures" : "Base currencies"} /> },
      { id: "target_type", header: "Target", getValue: (item) => item.target_type, renderCell: (item) => item.target_type === "usdm_perpetual" ? "USD-M perpetual" : "Base currency" },
      { id: "asset_count", header: "Assets", getValue: (item) => item.asset_count },
      { id: "is_locked", header: "Status", getValue: (item) => item.is_locked, renderCell: (item) => <ResourceStatusCell label={item.is_locked ? "Locked" : "Unlocked"} tone={item.is_locked ? "neutral" : "success"} /> },
      { id: "updated_at", header: "Updated", getValue: (item) => formatDate(item.updated_at) },
    ],
  }), [transport]);
  return <ResourceListPage definition={definition} pageSize={25} refreshable refreshKey={refreshKey} searchable searchPlaceholder="Search Derived Universes" primaryActions={[{ id: "create", label: "Create Derived Universe", tone: "primary", onSelect: onCreate }]} onRowActivate={onOpen} />;
}

function runTone(status: SignalConfiguration["latest_run_status"]): "success" | "danger" | "info" | "neutral" {
  if (status === "SUCCEEDED") return "success";
  if (status === "FAILED") return "danger";
  if (status === "QUEUED" || status === "PENDING" || status === "RUNNING") return "info";
  return "neutral";
}

export function SignalsList({ transport, refreshKey, onCreate, onOpen }: ListProps<SignalConfiguration>) {
  const definition = useMemo(() => defineResourceApplication({
    id: "binance-market-cap-signals",
    label: "Market-cap signals",
    itemLabel: "signal Job",
    description: "Scheduled market-cap weighting signals sourced from unlocked, materialized Derived Universes.",
    getId: (item: SignalConfiguration) => item.uid,
    adapter: adapter<SignalConfiguration>(transport, API_ENDPOINTS.signalJobs, API_ENDPOINTS.signalJobDiscovery, (uid) => `${API_ENDPOINTS.signalJobs}/${encodeURIComponent(uid)}`, "name"),
    columns: [
      { id: "name", header: "Signal", sortableKey: "name", getValue: (item) => item.name, renderCell: (item) => <ResourceIconLabelCell icon={<RadioTower size={17} />} label={item.name} meta="market-cap weighted" /> },
      // Ids match the columns binance-connectors discovers (its resource_discovery() turns `_` into `-`);
      // the SDK renders only discovered columns and uses a local renderer only for a matching id.
      { id: "lifecycle-state", header: "State", getValue: (item) => lifecycleLabel(item.lifecycle_state), renderCell: (item) => <ResourceStatusCell label={lifecycleLabel(item.lifecycle_state)} tone={lifecycleTone(item.lifecycle_state)} /> },
      { id: "latest-run-status", header: "Last run", getValue: (item) => item.latest_run_status, renderCell: (item) => <ResourceStatusCell label={item.latest_run_status ?? "Not run"} tone={runTone(item.latest_run_status)} /> },
      { id: "latest-run-at", header: "Run at", getValue: (item) => formatDate(item.latest_run_at) },
    ],
  }), [transport]);
  return <ResourceListPage definition={definition} pageSize={25} refreshable refreshKey={refreshKey} searchable searchPlaceholder="Search market-cap signals" primaryActions={[{ id: "create", label: "New signal", tone: "primary", onSelect: onCreate }]} onRowActivate={onOpen} />;
}

export function RebalancesList({ transport, refreshKey, onCreate, onOpen }: ListProps<RebalanceConfiguration>) {
  const definition = useMemo(() => defineResourceApplication({
    id: "binance-rebalances",
    label: "Rebalance configurations",
    itemLabel: "rebalance configuration",
    description: "Calendar-event rules that convert scheduled crypto sessions into portfolio rebalance timestamps.",
    getId: (item: RebalanceConfiguration) => item.uid,
    adapter: adapter<RebalanceConfiguration>(transport, API_ENDPOINTS.rebalanceConfigurations, API_ENDPOINTS.rebalanceConfigurationDiscovery, (uid) => `${API_ENDPOINTS.rebalanceConfigurations}/${encodeURIComponent(uid)}`, "name"),
    columns: [
      { id: "name", header: "Configuration", sortableKey: "name", getValue: (item) => item.name, renderCell: (item) => <ResourceIconLabelCell icon={<CalendarClock size={17} />} label={item.name} meta={item.calendar_identifier} /> },
      { id: "event", header: "Event", getValue: (item) => item.rebalance_event.replace("_", " ") },
      { id: "cadence", header: "Cadence", getValue: (item) => item.rebalance_cadence.replace("_", " ") },
      { id: "offset", header: "Offset", getValue: (item) => `${item.event_offset_seconds}s` },
      { id: "updated", header: "Updated", getValue: (item) => formatDate(item.updated_at) },
    ],
  }), [transport]);
  return <ResourceListPage definition={definition} pageSize={25} refreshable refreshKey={refreshKey} searchable searchPlaceholder="Search rebalance configurations" primaryActions={[{ id: "create", label: "New rebalance", tone: "primary", onSelect: onCreate }]} onRowActivate={onOpen} />;
}

export function PortfoliosList({ transport, refreshKey, onCreate, onOpen }: ListProps<PortfolioConfiguration>) {
  const definition = useMemo(() => defineResourceApplication({
    id: "binance-market-cap-portfolios",
    label: "Market-cap portfolios",
    itemLabel: "portfolio configuration",
    description: "Scheduled portfolios that keep currency exposure or map it to registered Binance USD-M perpetual Futures with mandatory funding accounting.",
    getId: (item: PortfolioConfiguration) => item.uid,
    adapter: adapter<PortfolioConfiguration>(transport, API_ENDPOINTS.portfolioConfigurations, API_ENDPOINTS.portfolioConfigurationDiscovery, (uid) => `${API_ENDPOINTS.portfolioConfigurations}/${encodeURIComponent(uid)}`, "name"),
    columns: [
      { id: "name", header: "Portfolio", sortableKey: "name", getValue: (item) => item.name, renderCell: (item) => <ResourceIconLabelCell icon={<CircleDollarSign size={17} />} label={item.name} meta="1d · ffill" /> },
      { id: "exposure-type", header: "Exposure", getValue: (item) => item.exposure_type.replace("_", " ") },
      { id: "rebalance-strategy", header: "Rebalance", getValue: (item) => item.rebalance_strategy },
      { id: "latest-run-status", header: "Last run", getValue: (item) => item.latest_run_status, renderCell: (item) => <ResourceStatusCell label={item.latest_run_status ?? "Not run"} tone={runTone(item.latest_run_status)} /> },
      { id: "latest-run-at", header: "Run at", getValue: (item) => formatDate(item.latest_run_at) },
      { id: "updated-at", header: "Updated", getValue: (item) => formatDate(item.updated_at) },
    ],
  }), [transport]);
  return <ResourceListPage definition={definition} pageSize={25} refreshable refreshKey={refreshKey} searchable searchPlaceholder="Search portfolios" primaryActions={[{ id: "create", label: "New portfolio", tone: "primary", onSelect: onCreate }]} onRowActivate={onOpen} />;
}
