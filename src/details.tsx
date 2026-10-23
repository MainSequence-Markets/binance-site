import { ApplicationCard, ApplicationCardGrid } from "@dev-mainsequence/command-center-sdk/layout";
import { EntitySummary, ResourceDetailShell } from "@dev-mainsequence/command-center-sdk/views";
import { Activity, ArrowLeft, CheckCircle2, Play, RefreshCw, Trash2 } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";

import {
  API_ENDPOINTS,
  createApiClient,
  formatDate,
  formatNumber,
  normalizeSymbols,
  type Account,
  type ApiTransport,
  type Asset,
  type BarConfiguration,
  type BarConfigurationResolution,
  type DerivedUniverse,
  type DerivedUniverseMapping,
  type ConfigurationJobRun,
  type Holding,
  JOB_AWAITING_PUSH,
  type JobRunAccepted,
  type JobRunStatus,
  lifecycleLabel,
  type PortfolioConfiguration,
  type RebalanceConfiguration,
  type ResourceCollection,
  type RuntimeJob,
  type SignalConfiguration,
  type SignalObservations,
  type Universe,
} from "./api";

export type DetailKind = "asset" | "account" | "bars" | "universe" | "derived-universe" | "signal" | "rebalance" | "portfolio";

function errorMessage(error: unknown) { return error instanceof Error ? error.message : "The request failed."; }

/** The kind's shared Job schedule, declared in the binance-connectors workflow file. */
function jobSchedule(job: RuntimeJob | null) {
  if (!job) return JOB_AWAITING_PUSH;
  if (job.schedule_type === "crontab") return `${job.schedule_expression ?? ""} ${job.schedule_timezone ?? "UTC"}`.trim();
  if (job.schedule_type === "interval") return `Every ${job.schedule_every ?? 1} ${job.schedule_period ?? "days"}`;
  return "No schedule";
}
function itemPath(kind: DetailKind, uid: string) {
  const base = kind === "asset" ? API_ENDPOINTS.assets : kind === "account" ? API_ENDPOINTS.accounts : kind === "bars" ? API_ENDPOINTS.barConfigurations : kind === "universe" ? API_ENDPOINTS.universes : kind === "derived-universe" ? API_ENDPOINTS.derivedUniverses : kind === "signal" ? API_ENDPOINTS.signalJobs : kind === "rebalance" ? API_ENDPOINTS.rebalanceConfigurations : API_ENDPOINTS.portfolioConfigurations;
  return `${base}/${encodeURIComponent(uid)}`;
}

function useDetail<T>(transport: ApiTransport, kind: DetailKind, uid: string) {
  const api = useMemo(() => createApiClient(transport), [transport]);
  const [item, setItem] = useState<T | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null); const [version, setVersion] = useState(0);
  useEffect(() => { const controller = new AbortController(); setLoading(true); setError(null); api.get<T>(itemPath(kind, uid), controller.signal).then(setItem).catch((value: unknown) => { if (!controller.signal.aborted) setError(errorMessage(value)); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => controller.abort(); }, [api, kind, uid, version]);
  return { api, item, loading, error, setError, reload: useCallback(() => setVersion((value) => value + 1), []) };
}

function Actions({ children }: { children: ReactNode }) { return <div className="detail-actions"><button className="button button--secondary" type="button" data-back-button>{children}</button></div>; }
function BackButton({ onBack }: { onBack: () => void }) { return <button className="button button--secondary" type="button" onClick={onBack}><ArrowLeft size={15} /> All resources</button>; }
function Notice({ message, tone = "default" }: { message: string | null; tone?: "default" | "danger" | "success" }) { return message ? <div className={`notice notice--${tone}`}>{message}</div> : null; }

function Summary({ id, type, title, badges = [], fields = [], stats = [] }: { id: string; type: string; title: string; badges?: Array<{ key: string; label: string; tone?: string }>; fields?: Array<{ key: string; label: string; value: unknown }>; stats?: Array<{ key: string; label: string; value: unknown; display: string }> }) {
  return <EntitySummary summary={{ entity: { id, type, title }, badges, inline_fields: fields, highlight_fields: [], stats }} />;
}

function Shell({ kind, uid, title, loading, error, onBack, summary, children, actions }: { kind: string; uid: string; title?: string; loading: boolean; error: string | null; onBack: () => void; summary?: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return <ResourceDetailShell breadcrumbs={[{ id: kind, label: `${kind[0].toUpperCase()}${kind.slice(1)}s`, onSelect: onBack }, { id: uid, label: title ?? uid }]} loading={loading} loadingTitle={`Loading ${kind}…`} error={error ?? undefined} headerActions={<div className="button-row"><BackButton onBack={onBack} />{actions}</div>} summary={summary}>{children}</ResourceDetailShell>;
}

function DataList({ rows }: { rows: Array<{ label: string; value: ReactNode }> }) { return <dl className="data-list">{rows.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>; }

function RunsTable({ runs }: { runs: ConfigurationJobRun[] }) { return runs.length ? <div className="table-wrap"><table className="compact-table"><thead><tr><th>Status</th><th>Started</th><th>Ended</th><th>Commit</th><th>Failure</th></tr></thead><tbody>{runs.map((run) => <tr key={run.uid}><td><span className={`status-pill status-pill--${run.status.toLowerCase()}`}>{run.status}</span></td><td>{formatDate(run.execution_start)}</td><td>{formatDate(run.execution_end)}</td><td><code>{run.commit_hash?.slice(0, 8) ?? "—"}</code></td><td>{run.failure_message ?? "—"}</td></tr>)}</tbody></table></div> : <p className="empty-copy">No JobRuns have been recorded yet.</p>; }

function AssetDetail({ uid, transport, onBack }: DetailProps) {
  const state = useDetail<Asset>(transport, "asset", uid); const item = state.item;
  return <Shell kind="asset" uid={uid} title={item?.display_symbol ?? item?.binance_symbol} {...state} onBack={onBack} summary={item ? <Summary id={item.uid} type="Binance Asset" title={item.display_symbol ?? item.binance_symbol} badges={[{ key: "status", label: item.status ?? "Registered", tone: "success" }]} fields={[{ key: "symbol", label: "Binance symbol", value: item.binance_symbol }, { key: "identifier", label: "Canonical identifier", value: item.unique_identifier }, { key: "family", label: "Family", value: item.asset_family }, { key: "kind", label: "Kind", value: item.asset_kind }, { key: "type", label: "Asset type", value: item.asset_type }]} stats={[]} /> : undefined}>{item ? <ApplicationCard header={<h3>Provider metadata</h3>}><pre className="result-summary">{JSON.stringify(item, null, 2)}</pre></ApplicationCard> : null}</Shell>;
}

interface DetailProps { uid: string; transport: ApiTransport; onBack: () => void; onChanged: () => void }

function AccountDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<Account>(transport, "account", uid); const item = state.item; const [holdings, setHoldings] = useState<Holding[]>([]); const [pending, setPending] = useState(false); const [notice, setNotice] = useState<string | null>(null);
  const loadHoldings = useCallback(async () => { try { const response = await state.api.get<ResourceCollection<Holding>>(`${itemPath("account", uid)}/holdings/latest?limit=100&offset=0`); setHoldings(response.items); } catch (value) { state.setError(errorMessage(value)); } }, [state.api, state.setError, uid]);
  useEffect(() => { void loadHoldings(); }, [loadHoldings]);
  async function action(actionName: "refresh" | "capture") { setPending(true); setNotice(null); try { if (actionName === "refresh") await state.api.post(`${itemPath("account", uid)}/actions/refresh`); else await state.api.post(`${itemPath("account", uid)}/holdings/actions/capture`, {}); setNotice(actionName === "refresh" ? "Account metadata refreshed." : "Holdings snapshot captured."); state.reload(); await loadHoldings(); onChanged(); } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  return <Shell kind="account" uid={uid} title={item?.account_name} {...state} onBack={onBack} actions={<><button className="button button--secondary" disabled={pending} onClick={() => void action("refresh")}><RefreshCw size={15} /> Refresh</button><button className="button button--primary" disabled={pending} onClick={() => void action("capture")}><Activity size={15} /> Capture holdings</button></>} summary={item ? <Summary id={item.uid} type="Binance Account" title={item.account_name} badges={[{ key: "state", label: item.account_is_active ? "Active" : "Inactive", tone: item.account_is_active ? "success" : "default" }, { key: "family", label: item.account_family }]} fields={[{ key: "identifier", label: "Identifier", value: item.unique_identifier }, { key: "fingerprint", label: "API key fingerprint", value: item.api_key_fingerprint ?? "—" }, { key: "credentials", label: "Credentials", value: item.has_credentials ? `Stored encrypted ${formatDate(item.credentials_updated_at)}${item.credentials_updated_by_user_uid ? ` by ${item.credentials_updated_by_user_uid}` : ""}` : "Not stored" }, { key: "snapshot", label: "Last refresh", value: formatDate(item.snapshot_time) }]} stats={[{ key: "holdings", label: "Current holdings", value: holdings.length, display: String(holdings.length) }]} /> : undefined}><Notice message={notice} tone="success" /><ApplicationCard header={<div className="card-heading"><div><span className="eyebrow">Latest snapshot</span><h3>Holdings</h3></div><span>{holdings.length} positions</span></div>} contentPadding="none">{holdings.length ? <div className="table-wrap"><table className="compact-table"><thead><tr><th>Asset</th><th>Quantity</th><th>Direction</th><th>Captured</th></tr></thead><tbody>{holdings.map((holding) => <tr key={`${holding.holdings_set_uid}:${holding.asset_identifier}`}><td>{holding.asset_identifier}</td><td>{formatNumber(holding.quantity, 8)}</td><td>{holding.direction === 1 ? "Long" : "Short"}</td><td>{formatDate(holding.time_index)}</td></tr>)}</tbody></table></div> : <p className="empty-copy empty-copy--padded">Capture holdings to create the first snapshot.</p>}</ApplicationCard></Shell>;
}

function BarsDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<BarConfiguration>(transport, "bars", uid); const item = state.item; const [resolution, setResolution] = useState<BarConfigurationResolution | null>(null); const [pending, setPending] = useState(false);
  async function resolve() { setPending(true); state.setError(null); try { setResolution(await state.api.post<BarConfigurationResolution>(`${itemPath("bars", uid)}/actions/resolve`, {})); } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  async function remove() { if (!window.confirm("Delete this bars configuration?")) return; setPending(true); try { await state.api.delete(itemPath("bars", uid)); onChanged(); onBack(); } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  return <Shell kind="bars configuration" uid={uid} title={item?.name} {...state} onBack={onBack} actions={<><button className="button button--secondary" disabled={pending} onClick={() => void resolve()}><CheckCircle2 size={15} /> Resolve</button><button className="button button--danger" disabled={pending} onClick={() => void remove()}><Trash2 size={15} /> Delete</button></>} summary={item ? <Summary id={item.uid} type="Binance Bars Configuration" title={item.name} badges={[{ key: "enabled", label: item.enabled ? "Enabled" : "Disabled", tone: item.enabled ? "success" : "default" }, { key: "frequency", label: item.frequency_id }]} fields={[{ key: "kind", label: "Bar kind", value: item.bar_kind.replace("_", " ") }, { key: "updated", label: "Updated", value: formatDate(item.updated_at) }]} stats={[]} /> : undefined}>{resolution ? <ApplicationCard header={<h3>Resolved market data</h3>}><DataList rows={[{ label: "Dataset", value: resolution.dataset_identifier }, { label: "Cadence", value: resolution.cadence }, { label: "Columns", value: resolution.columns.join(", ") }]} /></ApplicationCard> : <ApplicationCard><p className="empty-copy">Resolve this domain profile to verify its internally managed Binance bars dataset. Portfolios store only this configuration UID.</p></ApplicationCard>}</Shell>;
}

function UniverseDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<Universe>(transport, "universe", uid);
  const item = state.item;
  const [assets, setAssets] = useState<Asset[]>([]);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [stablecoinSymbols, setStablecoinSymbols] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const isStablecoinUniverse = item?.source_kind === "stablecoins";

  const loadAssets = useCallback(async () => {
    try {
      const response = await state.api.get<ResourceCollection<Asset>>(
        itemPath("universe", uid) + "/assets?limit=100&offset=0",
      );
      setAssets(response.items);
    } catch (value) {
      state.setError(errorMessage(value));
    }
  }, [state.api, state.setError, uid]);

  useEffect(() => { void loadAssets(); }, [loadAssets]);
  useEffect(() => {
    if (!isStablecoinUniverse) return;
    setStablecoinSymbols(
      assets
        .map((asset) => asset.display_symbol ?? asset.binance_symbol)
        .filter(Boolean)
        .join("\n"),
    );
  }, [assets, isStablecoinUniverse]);

  async function run(execute: boolean) {
    setPending(true);
    setNotice(null);
    state.setError(null);
    try {
      setResult(await state.api.post<Record<string, unknown>>(
        API_ENDPOINTS.universes + "/run",
        { selection: { mode: "explicit", uids: [uid] }, options: { execute } },
      ));
      if (execute) {
        state.reload();
        await loadAssets();
        onChanged();
      }
    } catch (value) {
      state.setError(errorMessage(value));
    } finally {
      setPending(false);
    }
  }

  async function saveStablecoins() {
    const currencySymbols = normalizeSymbols(stablecoinSymbols);
    if (!currencySymbols.length) {
      state.setError("The Stablecoins Universe must contain at least one symbol.");
      return;
    }
    setPending(true);
    setNotice(null);
    state.setError(null);
    try {
      await state.api.patch<Universe>(
        itemPath("universe", uid),
        { currency_symbols: currencySymbols },
      );
      setNotice("Stablecoin quote assets updated.");
      state.reload();
      await loadAssets();
      onChanged();
    } catch (value) {
      state.setError(errorMessage(value));
    } finally {
      setPending(false);
    }
  }

  const detailActions = isStablecoinUniverse ? undefined : (
    <>
      <button className="button button--secondary" disabled={pending} onClick={() => void run(false)}>
        <Play size={15} /> Plan refresh
      </button>
      <button className="button button--primary" disabled={pending || item?.is_locked} onClick={() => void run(true)}>
        <RefreshCw size={15} /> Refresh membership
      </button>
    </>
  );

  return <Shell
    kind="universe"
    uid={uid}
    title={item?.display_name}
    {...state}
    onBack={onBack}
    actions={detailActions}
    summary={item ? <Summary
      id={item.uid}
      type="Asset Universe"
      title={item.display_name}
      badges={[
        { key: "state", label: item.is_locked ? "Locked" : "Unlocked", tone: item.is_locked ? "default" : "success" },
        { key: "provider", label: isStablecoinUniverse ? "Manual membership" : item.provider },
      ]}
      fields={isStablecoinUniverse ? [
        { key: "category", label: "Asset Category", value: item.asset_category?.unique_identifier ?? item.asset_category_uid },
        { key: "purpose", label: "Purpose", value: "Quote assets for Futures and portfolio valuation" },
      ] : [
        { key: "category", label: "Asset Category", value: item.asset_category?.unique_identifier ?? item.asset_category_uid },
        { key: "denomination", label: "Market-cap denomination", value: item.denomination },
        { key: "stablecoins", label: "Stablecoins", value: item.exclude_stablecoins ? "Excluded" : "Included" },
        { key: "excluded", label: "Excluded currencies", value: item.excluded_currency_symbols.join(", ") || "None" },
      ]}
      stats={isStablecoinUniverse ? [
        { key: "assets", label: "Stablecoins", value: item.asset_count, display: String(item.asset_count) },
      ] : [
        { key: "assets", label: "Currencies", value: item.asset_count, display: String(item.asset_count) },
        { key: "target", label: "Target top N", value: item.top_n, display: String(item.top_n) },
      ]}
    /> : undefined}
  >
    <Notice message={notice} tone="success" />
    <ApplicationCardGrid minimumCardWidth="24rem">
      {isStablecoinUniverse ? <ApplicationCard header={<h3>Maintain stablecoin quote assets</h3>}>
        <div className="form-stack">
          <p className="dialog__intro">These symbols are registered as currency Assets and are the only choices shown in Futures and portfolio quote-asset pickers.</p>
          <label className="field">
            <span className="field__label">Stablecoin symbols</span>
            <textarea
              rows={8}
              value={stablecoinSymbols}
              onChange={(event) => setStablecoinSymbols(event.target.value)}
              disabled={pending || item?.is_locked}
              placeholder="USDT\nUSDC"
            />
            <span className="field__hint">Separate symbols with commas, spaces, or new lines.</span>
          </label>
          <div className="button-row">
            <button
              className="button button--primary"
              type="button"
              disabled={pending || item?.is_locked || !normalizeSymbols(stablecoinSymbols).length}
              onClick={() => void saveStablecoins()}
            >
              <CheckCircle2 size={15} /> {pending ? "Saving…" : "Save stablecoins"}
            </button>
          </div>
        </div>
      </ApplicationCard> : null}
      <ApplicationCard header={<h3>Registered currencies</h3>} contentPadding="none">
        {assets.length ? <div className="table-wrap"><table className="compact-table">
          <thead><tr><th>Symbol</th><th>Family</th><th>Identifier</th></tr></thead>
          <tbody>{assets.map((asset) => <tr key={asset.uid}>
            <td>{asset.display_symbol ?? asset.binance_symbol}</td>
            <td>{asset.asset_family}</td>
            <td><code>{asset.unique_identifier}</code></td>
          </tr>)}</tbody>
        </table></div> : <p className="empty-copy empty-copy--padded">
          {isStablecoinUniverse ? "No stablecoin membership is registered." : "Run the Universe to materialize membership."}
        </p>}
      </ApplicationCard>
      {!isStablecoinUniverse && result ? <ApplicationCard header={<h3>Latest run result</h3>}>
        <pre className="result-summary">{JSON.stringify(result, null, 2)}</pre>
      </ApplicationCard> : null}
    </ApplicationCardGrid>
  </Shell>;
}

function DerivedUniverseDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<DerivedUniverse>(transport, "derived-universe", uid);
  const item = state.item;
  const [assets, setAssets] = useState<Asset[]>([]);
  const [mappings, setMappings] = useState<DerivedUniverseMapping[]>([]);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [pending, setPending] = useState(false);

  const loadRelated = useCallback(async () => {
    try {
      const [assetResponse, mappingResponse] = await Promise.all([
        state.api.get<ResourceCollection<Asset>>(`${itemPath("derived-universe", uid)}/assets?limit=100&offset=0`),
        state.api.get<DerivedUniverseMapping[]>(`${itemPath("derived-universe", uid)}/mappings?active_only=true`),
      ]);
      setAssets(assetResponse.items);
      setMappings(mappingResponse);
    } catch (value) {
      state.setError(errorMessage(value));
    }
  }, [state.api, state.setError, uid]);

  useEffect(() => { void loadRelated(); }, [loadRelated]);

  async function materialize(execute: boolean) {
    setPending(true);
    state.setError(null);
    try {
      setResult(await state.api.post<Record<string, unknown>>(`${itemPath("derived-universe", uid)}/materialize?execute=${String(execute)}`, {}));
      if (execute) {
        state.reload();
        await loadRelated();
        onChanged();
      }
    } catch (value) {
      state.setError(errorMessage(value));
    } finally {
      setPending(false);
    }
  }

  async function toggleLock() {
    if (!item) return;
    setPending(true);
    state.setError(null);
    try {
      await state.api.patch(itemPath("derived-universe", uid), { is_locked: !item.is_locked });
      state.reload();
      onChanged();
    } catch (value) {
      state.setError(errorMessage(value));
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (!window.confirm("Delete this Derived Universe and its mapping rows?")) return;
    setPending(true);
    state.setError(null);
    try {
      await state.api.delete(itemPath("derived-universe", uid));
      onChanged();
      onBack();
    } catch (value) {
      state.setError(errorMessage(value));
    } finally {
      setPending(false);
    }
  }

  return <Shell
    kind="derived universe"
    uid={uid}
    title={item?.display_name}
    {...state}
    onBack={onBack}
    actions={<>
      <button className="button button--secondary" disabled={pending} onClick={() => void materialize(false)}><Play size={15} /> Plan bridge</button>
      <button className="button button--primary" disabled={pending || item?.is_locked} onClick={() => void materialize(true)}><RefreshCw size={15} /> Materialize</button>
      <button className="button button--secondary" disabled={pending || !item} onClick={() => void toggleLock()}>{item?.is_locked ? "Unlock" : "Lock"}</button>
      <button className="button button--danger" disabled={pending} onClick={() => void remove()}><Trash2 size={15} /> Delete</button>
    </>}
    summary={item ? <Summary
      id={item.uid}
      type="Derived Universe"
      title={item.display_name}
      badges={[
        { key: "state", label: item.is_locked ? "Locked" : "Unlocked", tone: item.is_locked ? "default" : "success" },
        { key: "target", label: item.target_type === "usdm_perpetual" ? "USD-M perpetual" : "Base currency" },
      ]}
      fields={[
        { key: "source", label: "Source Universe", value: item.source_universe_uid },
        { key: "quote", label: "Futures quote Asset", value: item.valuation_quote_asset_uid ?? "Not applicable" },
        { key: "category", label: "Target Asset Category", value: item.asset_category?.unique_identifier ?? item.asset_category_uid },
        { key: "materialized", label: "Last materialized", value: formatDate(item.last_materialized_at) },
      ]}
      stats={[
        { key: "assets", label: "Target Assets", value: item.asset_count, display: String(item.asset_count) },
        { key: "mappings", label: "Active mappings", value: item.mapping_count, display: String(item.mapping_count) },
      ]}
    /> : undefined}
  >
    <ApplicationCardGrid minimumCardWidth="28rem">
      <ApplicationCard header={<h3>Target Assets</h3>} contentPadding="none">{assets.length ? <div className="table-wrap"><table className="compact-table"><thead><tr><th>Asset</th><th>Family</th><th>Identifier</th></tr></thead><tbody>{assets.map((asset) => <tr key={asset.uid}><td>{asset.display_symbol ?? asset.binance_symbol}</td><td>{asset.asset_family}</td><td><code>{asset.unique_identifier}</code></td></tr>)}</tbody></table></div> : <p className="empty-copy empty-copy--padded">Materialize the bridge to populate its target Assets.</p>}</ApplicationCard>
      <ApplicationCard header={<h3>Currency-to-target mappings</h3>} contentPadding="none">{mappings.length ? <div className="table-wrap"><table className="compact-table"><thead><tr><th>Rank</th><th>Source currency</th><th>Target Asset</th><th>Binance symbol</th></tr></thead><tbody>{mappings.map((mapping) => <tr key={mapping.uid}><td>{mapping.provider_rank}</td><td><code>{mapping.source_asset_identifier}</code></td><td><code>{mapping.target_asset_identifier}</code></td><td>{mapping.binance_symbol ?? "—"}</td></tr>)}</tbody></table></div> : <p className="empty-copy empty-copy--padded">No active mapping evidence has been materialized.</p>}</ApplicationCard>
      {result ? <ApplicationCard header={<h3>Latest bridge result</h3>}><pre className="result-summary">{JSON.stringify(result, null, 2)}</pre></ApplicationCard> : null}
    </ApplicationCardGrid>
  </Shell>;
}

function SignalDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<SignalConfiguration>(transport, "signal", uid); const item = state.item; const [observations, setObservations] = useState<SignalObservations | null>(null); const [runs, setRuns] = useState<ConfigurationJobRun[]>([]); const [currentRun, setCurrentRun] = useState<JobRunStatus | null>(null); const [pending, setPending] = useState(false); const [notice, setNotice] = useState<string | null>(null);
  const loadRelated = useCallback(async () => { const api = state.api; const [observationResult, runResult] = await Promise.allSettled([api.get<SignalObservations>(`${itemPath("signal", uid)}/observations?limit=100`), api.get<ConfigurationJobRun[]>(`${itemPath("signal", uid)}/runs?limit=25`)]); if (observationResult.status === "fulfilled") setObservations(observationResult.value); if (runResult.status === "fulfilled") setRuns(runResult.value); }, [state.api, uid]);
  useEffect(() => { void loadRelated(); }, [loadRelated]);
  async function action(actionName: "run" | "pause" | "resume" | "reconcile") { setPending(true); setNotice(null); state.setError(null); try { const response = await state.api.post<Record<string, unknown> | JobRunAccepted>(`${itemPath("signal", uid)}/actions/${actionName}`, {}); if (actionName === "run" && "status_url" in response) { let run = await state.api.get<JobRunStatus>(String(response.status_url)); setCurrentRun(run); while (["QUEUED", "PENDING", "RUNNING"].includes(run.status.toUpperCase())) { await new Promise((resolve) => window.setTimeout(resolve, Math.max(500, Number(response.poll_after_ms) || 1000))); run = await state.api.get<JobRunStatus>(String(response.status_url)); setCurrentRun(run); } setNotice(`Signal JobRun ${run.status.toLowerCase()}.`); } else setNotice(`Signal ${actionName} completed.`); state.reload(); await loadRelated(); onChanged(); } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  const latestIndex = observations?.time_indexes.at(-1); const latestWeights = observations?.assets.map((asset) => ({ asset, weight: asset.weights.at(-1) })).filter((row) => row.weight !== null && row.weight !== undefined).sort((left, right) => Number(right.weight) - Number(left.weight)) ?? [];
  return <Shell kind="signal" uid={uid} title={item?.name} {...state} onBack={onBack} actions={<><button className="button button--secondary" disabled={pending} onClick={() => void action("reconcile")}><RefreshCw size={15} /> Reconcile</button>{item ? <button className="button button--secondary" disabled={pending} onClick={() => void action(item.scheduled ? "pause" : "resume")}>{item.scheduled ? "Pause" : "Resume"}</button> : null}<button className="button button--primary" disabled={pending} onClick={() => void action("run")}><Play size={15} /> Run now</button></>} summary={item ? <Summary id={item.uid} type="Market-cap Signal" title={item.name} badges={[{ key: "state", label: lifecycleLabel(item.lifecycle_state), tone: item.lifecycle_state === "ready" ? "success" : item.lifecycle_state === "provisioning" ? "warning" : "default" }, { key: "weighting", label: item.weighting_method }]} fields={[{ key: "derived-universe", label: "Derived Universe UID", value: item.derived_universe_uid ?? "Legacy source Universe" }, { key: "market-cap", label: "Market-cap dataset", value: "Canonical BinanceMarketCapTS (automatic)" }, { key: "signal", label: "Signal UID", value: item.signal_uid }, { key: "scheduled", label: "Scheduled run", value: item.scheduled ? "Included" : "Paused" }, { key: "schedule", label: "Shared Job schedule", value: jobSchedule(item.job) }, { key: "job", label: "Job UID", value: item.job_uid ?? JOB_AWAITING_PUSH }]} stats={[{ key: "observations", label: "Observations", value: observations?.observation_count ?? 0, display: String(observations?.observation_count ?? 0) }, { key: "assets", label: "Weighted assets", value: observations?.asset_count ?? 0, display: String(observations?.asset_count ?? 0) }]} /> : undefined}><Notice message={notice} tone="success" />{currentRun ? <Notice message={`JobRun ${currentRun.uid}: ${currentRun.status}${currentRun.error ? ` — ${currentRun.error.message}` : ""}`} tone={currentRun.status.toUpperCase() === "FAILED" ? "danger" : "default"} /> : null}<ApplicationCardGrid minimumCardWidth="28rem"><ApplicationCard header={<div className="card-heading"><div><span className="eyebrow">Latest observation</span><h3>Market-cap weights</h3></div><span>{formatDate(latestIndex)}</span></div>} contentPadding="none">{latestWeights.length ? <div className="table-wrap"><table className="compact-table"><thead><tr><th>Target Asset</th><th>Weight</th></tr></thead><tbody>{latestWeights.map(({ asset, weight }) => <tr key={asset.asset_identifier}><td>{asset.symbol ?? asset.name ?? asset.asset_identifier}</td><td>{formatNumber(Number(weight) * 100, 3)}%</td></tr>)}</tbody></table></div> : <p className="empty-copy empty-copy--padded">Run the signal to publish the first weight observation.</p>}</ApplicationCard><ApplicationCard header={<h3>Recent JobRuns</h3>} contentPadding="none"><RunsTable runs={runs} /></ApplicationCard></ApplicationCardGrid></Shell>;
}

function RebalanceDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<RebalanceConfiguration>(transport, "rebalance", uid); const item = state.item; const [pending, setPending] = useState(false);
  async function remove() { if (!window.confirm("Delete this rebalance configuration?")) return; setPending(true); try { await state.api.delete(itemPath("rebalance", uid)); onChanged(); onBack(); } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  return <Shell kind="rebalance" uid={uid} title={item?.name} {...state} onBack={onBack} actions={<button className="button button--danger" disabled={pending} onClick={() => void remove()}><Trash2 size={15} /> Delete</button>} summary={item ? <Summary id={item.uid} type="Rebalance Configuration" title={item.name} badges={[{ key: "strategy", label: item.strategy }, { key: "cadence", label: item.rebalance_cadence }]} fields={[{ key: "calendar", label: "Calendar", value: item.calendar_identifier }, { key: "session", label: "Session", value: item.session_label }, { key: "event", label: "Event", value: item.rebalance_event }, { key: "offset", label: "Offset seconds", value: item.event_offset_seconds }, { key: "weekday", label: "Weekly day", value: item.rebalance_cadence === "weekly" ? item.rebalance_weekday : "Not applicable" }]} stats={[]} /> : undefined}><ApplicationCard header={<h3>Execution semantics</h3>}><p className="empty-copy">This rule emits a portfolio rebalance timestamp from the {item?.calendar_identifier ?? "crypto"} calendar. It does not recalculate market-cap weights; the linked signal owns that operation.</p></ApplicationCard></Shell>;
}

function PortfolioDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<PortfolioConfiguration>(transport, "portfolio", uid);
  const item = state.item;
  const [preflight, setPreflight] = useState<Record<string, unknown> | null>(null);
  const [runs, setRuns] = useState<ConfigurationJobRun[]>([]);
  const [currentRun, setCurrentRun] = useState<JobRunStatus | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const loadRuns = useCallback(async () => {
    try {
      setRuns(await state.api.get<ConfigurationJobRun[]>(`${itemPath("portfolio", uid)}/runs?limit=25`));
    } catch {
      setRuns([]);
    }
  }, [state.api, uid]);
  useEffect(() => { void loadRuns(); }, [loadRuns]);

  async function preflightRun() {
    setPending(true);
    state.setError(null);
    try {
      setPreflight(await state.api.post<Record<string, unknown>>(`${itemPath("portfolio", uid)}/actions/preflight`, {}));
    } catch (value) {
      state.setError(errorMessage(value));
    } finally {
      setPending(false);
    }
  }

  async function toggleScheduled() {
    if (!item) return;
    setPending(true);
    setNotice(null);
    state.setError(null);
    try {
      await state.api.patch<PortfolioConfiguration>(itemPath("portfolio", uid), { scheduled: !item.scheduled });
      setNotice(item.scheduled ? "Portfolio left out of the scheduled run." : "Portfolio included in the scheduled run.");
      state.reload();
      onChanged();
    } catch (value) {
      state.setError(errorMessage(value));
    } finally {
      setPending(false);
    }
  }

  async function run() {
    setPending(true);
    setNotice(null);
    state.setError(null);
    try {
      const accepted = await state.api.post<JobRunAccepted>(`${itemPath("portfolio", uid)}/actions/run`, {});
      let runState = await state.api.get<JobRunStatus>(accepted.status_url);
      setCurrentRun(runState);
      while (["QUEUED", "PENDING", "RUNNING"].includes(runState.status.toUpperCase())) {
        await new Promise((resolve) => window.setTimeout(resolve, Math.max(500, accepted.poll_after_ms || 1000)));
        runState = await state.api.get<JobRunStatus>(accepted.status_url);
        setCurrentRun(runState);
      }
      setNotice(`Portfolio JobRun ${runState.status.toLowerCase()}.`);
      state.reload();
      await loadRuns();
      onChanged();
    } catch (value) {
      state.setError(errorMessage(value));
    } finally {
      setPending(false);
    }
  }

  const futures = item?.exposure_type === "usdm_perpetual";
  return <Shell
    kind="portfolio"
    uid={uid}
    title={item?.name}
    {...state}
    onBack={onBack}
    actions={<>
      <button className="button button--secondary" disabled={pending} onClick={() => void preflightRun()}><CheckCircle2 size={15} /> Preflight</button>
      {item ? <button className="button button--secondary" disabled={pending} onClick={() => void toggleScheduled()}>{item.scheduled ? "Pause" : "Resume"}</button> : null}
      <button className="button button--primary" disabled={pending} onClick={() => void run()}><Play size={15} /> Run now</button>
    </>}
    summary={item ? <Summary
      id={item.uid}
      type="Market-cap Portfolio"
      title={item.name}
      badges={[
        { key: "run", label: item.latest_run_status ?? "Not run", tone: item.latest_run_status === "SUCCEEDED" ? "success" : "default" },
        { key: "exposure", label: item.exposure_type.replace("_", " ") },
        { key: "frequency", label: item.upsample_frequency_id },
      ]}
      fields={[
        { key: "signal", label: "Signal configuration", value: item.signal_configuration_uid },
        { key: "source-signal", label: "Source signal", value: item.source_signal_uid },
        { key: "portfolio-signal", label: "Portfolio signal", value: item.portfolio_signal_uid ?? "Resolve with preflight" },
        { key: "bars", label: "Bars configuration", value: item.bars_configuration_uid },
        { key: "rebalance", label: "Rebalance configuration", value: item.rebalance_configuration_uid },
        { key: "quote", label: "Valuation quote asset", value: item.valuation_quote_asset_uid },
        { key: "funding", label: "Funding dataset", value: item.funding_dataset_identifier ?? "Not applicable" },
        { key: "scheduled", label: "Scheduled run", value: item.scheduled ? "Included" : "Paused" },
        { key: "schedule", label: "Shared Job schedule", value: jobSchedule(item.job) },
        { key: "job", label: "Job UID", value: item.job_uid ?? JOB_AWAITING_PUSH },
        { key: "portfolio", label: "Portfolio UID", value: item.portfolio_uid ?? "Created by the first run" },
      ]}
      stats={[
        { key: "nav", label: "Initial NAV", value: item.initial_nav ?? 0, display: item.initial_nav === null ? "Not applicable" : formatNumber(item.initial_nav, 2) },
        { key: "fee", label: "Commission", value: item.commission_fee, display: `${formatNumber(item.commission_fee * 100, 4)}%` },
        { key: "staleness", label: "Max staleness", value: item.valuation_maximum_staleness_seconds, display: `${formatNumber(item.valuation_maximum_staleness_seconds / 3600, 1)}h` },
      ]}
    /> : undefined}
  >
    <Notice message={notice} tone="success" />
    {currentRun ? <Notice message={`JobRun ${currentRun.uid}: ${currentRun.status}${currentRun.error ? ` — ${currentRun.error.message}` : ""}`} tone={currentRun.status.toUpperCase() === "FAILED" ? "danger" : "default"} /> : null}
    <ApplicationCardGrid minimumCardWidth="28rem">
      {preflight ? <ApplicationCard header={<h3>Latest preflight</h3>}><pre className="result-summary">{JSON.stringify(preflight, null, 2)}</pre></ApplicationCard> : <ApplicationCard header={<h3>Portfolio pipeline</h3>}><DataList rows={[
        { label: "Signal", value: "Source Universe → Derived Universe target weights" },
        { label: "Exposure", value: futures ? "Derived Universe of registered Binance USD-M perpetual Futures" : "Derived Universe of base currencies" },
        { label: "Valuation", value: futures ? "Future bars plus canonical funding marks" : "Quote-pair daily close with bounded forward fill" },
        { label: "Funding", value: futures ? "Mandatory BinancePerpetualFundingRateTS cash flows" : "Not applicable" },
        { label: "Rebalance", value: item?.rebalance_strategy ?? "calendar_event_signal" },
      ]} /></ApplicationCard>}
      <ApplicationCard header={<h3>Recent JobRuns</h3>} contentPadding="none"><RunsTable runs={runs} /></ApplicationCard>
    </ApplicationCardGrid>
  </Shell>;
}

export function DetailView(props: DetailProps & { kind: DetailKind }) {
  return props.kind === "asset" ? <AssetDetail {...props} /> : props.kind === "account" ? <AccountDetail {...props} /> : props.kind === "bars" ? <BarsDetail {...props} /> : props.kind === "universe" ? <UniverseDetail {...props} /> : props.kind === "derived-universe" ? <DerivedUniverseDetail {...props} /> : props.kind === "signal" ? <SignalDetail {...props} /> : props.kind === "rebalance" ? <RebalanceDetail {...props} /> : <PortfolioDetail {...props} />;
}
