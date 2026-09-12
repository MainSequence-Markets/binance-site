import { ApplicationCard, ApplicationCardGrid } from "@dev-mainsequence/command-center-sdk/layout";
import { EntitySummary, ResourceDetailShell } from "@dev-mainsequence/command-center-sdk/views";
import { Activity, ArrowLeft, CheckCircle2, Play, RefreshCw, Trash2 } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";

import {
  API_ENDPOINTS,
  createApiClient,
  formatDate,
  formatNumber,
  type Account,
  type ApiTransport,
  type Asset,
  type BarConfiguration,
  type BarConfigurationResolution,
  type Holding,
  type JobRun,
  type JobRunAccepted,
  type PortfolioConfiguration,
  type RebalanceConfiguration,
  type ResourceCollection,
  type SignalConfiguration,
  type SignalObservations,
  type Universe,
  type UniverseSource,
} from "./api";

export type DetailKind = "asset" | "account" | "bars" | "source" | "universe" | "signal" | "rebalance" | "portfolio";

function errorMessage(error: unknown) { return error instanceof Error ? error.message : "The request failed."; }
function itemPath(kind: DetailKind, uid: string) {
  const base = kind === "asset" ? API_ENDPOINTS.assets : kind === "account" ? API_ENDPOINTS.accounts : kind === "bars" ? API_ENDPOINTS.barConfigurations : kind === "source" ? API_ENDPOINTS.universeSources : kind === "universe" ? API_ENDPOINTS.universes : kind === "signal" ? API_ENDPOINTS.signalJobs : kind === "rebalance" ? API_ENDPOINTS.rebalanceConfigurations : API_ENDPOINTS.portfolioConfigurations;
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
  return <ResourceDetailShell embedded breadcrumbs={[{ id: kind, label: `${kind[0].toUpperCase()}${kind.slice(1)}s`, onSelect: onBack }, { id: uid, label: title ?? uid }]} loading={loading} loadingTitle={`Loading ${kind}…`} error={error ?? undefined} headerActions={<div className="button-row"><BackButton onBack={onBack} />{actions}</div>} summary={summary}>{children}</ResourceDetailShell>;
}

function DataList({ rows }: { rows: Array<{ label: string; value: ReactNode }> }) { return <dl className="data-list">{rows.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>; }

function RunsTable({ runs }: { runs: JobRun[] }) { return runs.length ? <div className="table-wrap"><table className="compact-table"><thead><tr><th>Status</th><th>Started</th><th>Ended</th><th>Commit</th></tr></thead><tbody>{runs.map((run) => <tr key={run.uid}><td><span className={`status-pill status-pill--${run.status.toLowerCase()}`}>{run.status}</span></td><td>{formatDate(run.execution_start)}</td><td>{formatDate(run.execution_end)}</td><td><code>{run.commit_hash?.slice(0, 8) ?? "—"}</code></td></tr>)}</tbody></table></div> : <p className="empty-copy">No JobRuns have been recorded yet.</p>; }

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
  return <Shell kind="account" uid={uid} title={item?.account_name} {...state} onBack={onBack} actions={<><button className="button button--secondary" disabled={pending} onClick={() => void action("refresh")}><RefreshCw size={15} /> Refresh</button><button className="button button--primary" disabled={pending} onClick={() => void action("capture")}><Activity size={15} /> Capture holdings</button></>} summary={item ? <Summary id={item.uid} type="Binance Account" title={item.account_name} badges={[{ key: "state", label: item.account_is_active ? "Active" : "Inactive", tone: item.account_is_active ? "success" : "default" }, { key: "family", label: item.account_family }]} fields={[{ key: "identifier", label: "Identifier", value: item.unique_identifier }, { key: "key-secret", label: "API key Secret", value: item.api_key_secret_name }, { key: "api-secret", label: "API secret Secret", value: item.api_secret_secret_name }, { key: "snapshot", label: "Last refresh", value: formatDate(item.snapshot_time) }]} stats={[{ key: "holdings", label: "Current holdings", value: holdings.length, display: String(holdings.length) }]} /> : undefined}><Notice message={notice} tone="success" /><ApplicationCard header={<div className="card-heading"><div><span className="eyebrow">Latest snapshot</span><h3>Holdings</h3></div><span>{holdings.length} positions</span></div>} contentPadding="none">{holdings.length ? <div className="table-wrap"><table className="compact-table"><thead><tr><th>Asset</th><th>Quantity</th><th>Direction</th><th>Captured</th></tr></thead><tbody>{holdings.map((holding) => <tr key={`${holding.holdings_set_uid}:${holding.asset_identifier}`}><td>{holding.asset_identifier}</td><td>{formatNumber(holding.quantity, 8)}</td><td>{holding.direction === 1 ? "Long" : "Short"}</td><td>{formatDate(holding.time_index)}</td></tr>)}</tbody></table></div> : <p className="empty-copy empty-copy--padded">Capture holdings to create the first snapshot.</p>}</ApplicationCard></Shell>;
}

function BarsDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<BarConfiguration>(transport, "bars", uid); const item = state.item; const [resolution, setResolution] = useState<BarConfigurationResolution | null>(null); const [pending, setPending] = useState(false);
  async function resolve() { setPending(true); state.setError(null); try { setResolution(await state.api.post<BarConfigurationResolution>(`${itemPath("bars", uid)}/actions/resolve`, {})); } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  async function remove() { if (!window.confirm("Delete this bars configuration?")) return; setPending(true); try { await state.api.delete(itemPath("bars", uid)); onChanged(); onBack(); } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  return <Shell kind="bars configuration" uid={uid} title={item?.name} {...state} onBack={onBack} actions={<><button className="button button--secondary" disabled={pending} onClick={() => void resolve()}><CheckCircle2 size={15} /> Resolve</button><button className="button button--danger" disabled={pending} onClick={() => void remove()}><Trash2 size={15} /> Delete</button></>} summary={item ? <Summary id={item.uid} type="Binance Bars Configuration" title={item.name} badges={[{ key: "enabled", label: item.enabled ? "Enabled" : "Disabled", tone: item.enabled ? "success" : "default" }, { key: "frequency", label: item.frequency_id }]} fields={[{ key: "kind", label: "Bar kind", value: item.bar_kind.replace("_", " ") }, { key: "updated", label: "Updated", value: formatDate(item.updated_at) }]} stats={[]} /> : undefined}>{resolution ? <ApplicationCard header={<h3>Resolved market data</h3>}><DataList rows={[{ label: "Dataset", value: resolution.dataset_identifier }, { label: "Cadence", value: resolution.cadence }, { label: "Columns", value: resolution.columns.join(", ") }]} /></ApplicationCard> : <ApplicationCard><p className="empty-copy">Resolve this domain profile to verify its internally managed Binance bars dataset. Portfolios store only this configuration UID.</p></ApplicationCard>}</Shell>;
}

function SourceDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<UniverseSource>(transport, "source", uid); const item = state.item; const [preview, setPreview] = useState<Record<string, unknown> | null>(null); const [pending, setPending] = useState(false);
  async function runPreview() { setPending(true); state.setError(null); try { setPreview(await state.api.post<Record<string, unknown>>(`${itemPath("source", uid)}/preview`)); } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  async function remove() { if (!window.confirm("Delete this Universe source?")) return; setPending(true); try { await state.api.delete(itemPath("source", uid)); onChanged(); onBack(); } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  return <Shell kind="universe source" uid={uid} title={item?.name} {...state} onBack={onBack} actions={<><button className="button button--secondary" disabled={pending} onClick={() => void runPreview()}><Play size={15} /> Preview</button><button className="button button--danger" disabled={pending} onClick={() => void remove()}><Trash2 size={15} /> Delete</button></>} summary={item ? <Summary id={item.uid} type="Market-cap Universe Source" title={item.name} badges={[{ key: "provider", label: item.provider }, { key: "enabled", label: item.enabled ? "Enabled" : "Disabled", tone: item.enabled ? "success" : "default" }]} fields={[{ key: "kind", label: "Source kind", value: item.source_kind }, { key: "denomination", label: "Denomination", value: item.denomination }, { key: "stablecoins", label: "Stablecoins", value: item.exclude_stablecoins ? "Excluded" : "Included" }, { key: "excluded", label: "Excluded currencies", value: item.excluded_currency_symbols.join(", ") || "None" }, { key: "updated", label: "Updated", value: formatDate(item.updated_at) }]} stats={[{ key: "top", label: "Top currencies", value: item.top_n, display: String(item.top_n) }]} /> : undefined}>{preview ? <ApplicationCard header={<h3>Current extraction preview</h3>}><pre className="result-summary">{JSON.stringify(preview, null, 2)}</pre></ApplicationCard> : <ApplicationCard><p className="empty-copy">Preview this source to inspect the current CoinLore extraction plan before creating or refreshing a Universe.</p></ApplicationCard>}</Shell>;
}

function UniverseDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<Universe>(transport, "universe", uid); const item = state.item; const [assets, setAssets] = useState<Asset[]>([]); const [result, setResult] = useState<Record<string, unknown> | null>(null); const [pending, setPending] = useState(false);
  const loadAssets = useCallback(async () => { try { const response = await state.api.get<ResourceCollection<Asset>>(`${itemPath("universe", uid)}/assets?limit=100&offset=0`); setAssets(response.items); } catch (value) { state.setError(errorMessage(value)); } }, [state.api, state.setError, uid]);
  useEffect(() => { void loadAssets(); }, [loadAssets]);
  async function run(execute: boolean) { setPending(true); state.setError(null); try { setResult(await state.api.post<Record<string, unknown>>(`${API_ENDPOINTS.universes}/run`, { selection: { mode: "explicit", uids: [uid] }, options: { execute } })); if (execute) { state.reload(); await loadAssets(); onChanged(); } } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  return <Shell kind="universe" uid={uid} title={item?.display_name} {...state} onBack={onBack} actions={<><button className="button button--secondary" disabled={pending} onClick={() => void run(false)}><Play size={15} /> Plan refresh</button><button className="button button--primary" disabled={pending || !item?.is_active} onClick={() => void run(true)}><RefreshCw size={15} /> Refresh membership</button></>} summary={item ? <Summary id={item.uid} type="Asset Universe" title={item.display_name} badges={[{ key: "state", label: item.is_active ? "Active" : "Inactive", tone: item.is_active ? "success" : "default" }, { key: "provider", label: item.provider }]} fields={[{ key: "source", label: "Source UID", value: item.source_uid }, { key: "category", label: "Asset Category", value: item.asset_category?.unique_identifier ?? item.asset_category_uid }, { key: "denomination", label: "Market-cap denomination", value: item.denomination }, { key: "stablecoins", label: "Stablecoins", value: item.exclude_stablecoins ? "Excluded" : "Included" }, { key: "excluded", label: "Excluded currencies", value: item.excluded_currency_symbols.join(", ") || "None" }]} stats={[{ key: "assets", label: "Currencies", value: item.asset_count, display: String(item.asset_count) }, { key: "target", label: "Target top N", value: item.top_n, display: String(item.top_n) }]} /> : undefined}><ApplicationCardGrid minimumCardWidth="24rem"><ApplicationCard header={<h3>Registered currencies</h3>} contentPadding="none">{assets.length ? <div className="table-wrap"><table className="compact-table"><thead><tr><th>Symbol</th><th>Family</th><th>Identifier</th></tr></thead><tbody>{assets.map((asset) => <tr key={asset.uid}><td>{asset.display_symbol ?? asset.binance_symbol}</td><td>{asset.asset_family}</td><td><code>{asset.unique_identifier}</code></td></tr>)}</tbody></table></div> : <p className="empty-copy empty-copy--padded">Run the Universe to materialize membership.</p>}</ApplicationCard>{result ? <ApplicationCard header={<h3>Latest run result</h3>}><pre className="result-summary">{JSON.stringify(result, null, 2)}</pre></ApplicationCard> : null}</ApplicationCardGrid></Shell>;
}

function SignalDetail({ uid, transport, onBack, onChanged }: DetailProps) {
  const state = useDetail<SignalConfiguration>(transport, "signal", uid); const item = state.item; const [observations, setObservations] = useState<SignalObservations | null>(null); const [runs, setRuns] = useState<JobRun[]>([]); const [currentRun, setCurrentRun] = useState<JobRun | null>(null); const [pending, setPending] = useState(false); const [notice, setNotice] = useState<string | null>(null);
  const loadRelated = useCallback(async () => { const api = state.api; const [observationResult, runResult] = await Promise.allSettled([api.get<SignalObservations>(`${itemPath("signal", uid)}/observations?limit=100`), api.get<JobRun[]>(`${itemPath("signal", uid)}/runs?limit=25`)]); if (observationResult.status === "fulfilled") setObservations(observationResult.value); if (runResult.status === "fulfilled") setRuns(runResult.value); }, [state.api, uid]);
  useEffect(() => { void loadRelated(); }, [loadRelated]);
  async function action(actionName: "run" | "pause" | "reconcile") { setPending(true); setNotice(null); state.setError(null); try { const response = await state.api.post<Record<string, unknown> | JobRunAccepted>(`${itemPath("signal", uid)}/actions/${actionName}`, {}); if (actionName === "run" && "status_url" in response) { let run = await state.api.get<JobRun>(String(response.status_url)); setCurrentRun(run); while (["QUEUED", "PENDING", "RUNNING"].includes(run.status.toUpperCase())) { await new Promise((resolve) => window.setTimeout(resolve, Math.max(500, Number(response.poll_after_ms) || 1000))); run = await state.api.get<JobRun>(String(response.status_url)); setCurrentRun(run); } setNotice(`Signal JobRun ${run.status.toLowerCase()}.`); } else setNotice(`Signal ${actionName} completed.`); state.reload(); await loadRelated(); onChanged(); } catch (value) { state.setError(errorMessage(value)); } finally { setPending(false); } }
  const latestIndex = observations?.time_indexes.at(-1); const latestWeights = observations?.assets.map((asset) => ({ asset, weight: asset.weights.at(-1) })).filter((row) => row.weight !== null && row.weight !== undefined).sort((left, right) => Number(right.weight) - Number(left.weight)) ?? [];
  return <Shell kind="signal" uid={uid} title={item?.name} {...state} onBack={onBack} actions={<><button className="button button--secondary" disabled={pending} onClick={() => void action("reconcile")}><RefreshCw size={15} /> Reconcile</button>{item?.lifecycle_state === "ready" ? <button className="button button--secondary" disabled={pending} onClick={() => void action("pause")}>Pause</button> : null}<button className="button button--primary" disabled={pending} onClick={() => void action("run")}><Play size={15} /> Run now</button></>} summary={item ? <Summary id={item.uid} type="Market-cap Signal" title={item.name} badges={[{ key: "state", label: item.lifecycle_state, tone: item.lifecycle_state === "ready" ? "success" : "default" }, { key: "weighting", label: item.weighting_method }]} fields={[{ key: "universe", label: "Universe UID", value: item.universe_uid }, { key: "market-cap", label: "Market-cap dataset", value: "Canonical BinanceMarketCapTS (automatic)" }, { key: "signal", label: "Signal UID", value: item.signal_uid }, { key: "job", label: "Job UID", value: item.job_uid ?? "Provisioning" }]} stats={[{ key: "observations", label: "Observations", value: observations?.observation_count ?? 0, display: String(observations?.observation_count ?? 0) }, { key: "assets", label: "Weighted assets", value: observations?.asset_count ?? 0, display: String(observations?.asset_count ?? 0) }]} /> : undefined}><Notice message={notice} tone="success" />{currentRun ? <Notice message={`JobRun ${currentRun.uid}: ${currentRun.status}${currentRun.error ? ` — ${currentRun.error.message}` : ""}`} tone={currentRun.status.toUpperCase() === "FAILED" ? "danger" : "default"} /> : null}<ApplicationCardGrid minimumCardWidth="28rem"><ApplicationCard header={<div className="card-heading"><div><span className="eyebrow">Latest observation</span><h3>Market-cap weights</h3></div><span>{formatDate(latestIndex)}</span></div>} contentPadding="none">{latestWeights.length ? <div className="table-wrap"><table className="compact-table"><thead><tr><th>Base currency</th><th>Weight</th></tr></thead><tbody>{latestWeights.map(({ asset, weight }) => <tr key={asset.asset_identifier}><td>{asset.symbol ?? asset.name ?? asset.asset_identifier}</td><td>{formatNumber(Number(weight) * 100, 3)}%</td></tr>)}</tbody></table></div> : <p className="empty-copy empty-copy--padded">Run the signal to publish the first weight observation.</p>}</ApplicationCard><ApplicationCard header={<h3>Recent JobRuns</h3>} contentPadding="none"><RunsTable runs={runs} /></ApplicationCard></ApplicationCardGrid></Shell>;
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
  const [runs, setRuns] = useState<JobRun[]>([]);
  const [currentRun, setCurrentRun] = useState<JobRun | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const loadRuns = useCallback(async () => {
    try {
      setRuns(await state.api.get<JobRun[]>(`${itemPath("portfolio", uid)}/runs?limit=25`));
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

  async function run() {
    setPending(true);
    setNotice(null);
    state.setError(null);
    try {
      const accepted = await state.api.post<JobRunAccepted>(`${itemPath("portfolio", uid)}/actions/run`, {});
      let runState = await state.api.get<JobRun>(accepted.status_url);
      setCurrentRun(runState);
      while (["QUEUED", "PENDING", "RUNNING"].includes(runState.status.toUpperCase())) {
        await new Promise((resolve) => window.setTimeout(resolve, Math.max(500, accepted.poll_after_ms || 1000)));
        runState = await state.api.get<JobRun>(accepted.status_url);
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
        { key: "job", label: "Job UID", value: item.job_uid ?? "Provisioning" },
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
        { label: "Signal", value: "Universe → market-cap currency weights" },
        { label: "Exposure", value: futures ? "Currencies → registered Binance USD-M perpetual Futures" : "Direct currency holdings" },
        { label: "Valuation", value: futures ? "Future bars plus canonical funding marks" : "Quote-pair daily close with bounded forward fill" },
        { label: "Funding", value: futures ? "Mandatory BinancePerpetualFundingRateTS cash flows" : "Not applicable" },
        { label: "Rebalance", value: item?.rebalance_strategy ?? "calendar_event_signal" },
      ]} /></ApplicationCard>}
      <ApplicationCard header={<h3>Recent JobRuns</h3>} contentPadding="none"><RunsTable runs={runs} /></ApplicationCard>
    </ApplicationCardGrid>
  </Shell>;
}

export function DetailView(props: DetailProps & { kind: DetailKind }) {
  return props.kind === "asset" ? <AssetDetail {...props} /> : props.kind === "account" ? <AccountDetail {...props} /> : props.kind === "bars" ? <BarsDetail {...props} /> : props.kind === "source" ? <SourceDetail {...props} /> : props.kind === "universe" ? <UniverseDetail {...props} /> : props.kind === "signal" ? <SignalDetail {...props} /> : props.kind === "rebalance" ? <RebalanceDetail {...props} /> : <PortfolioDetail {...props} />;
}
