import { ProgressStageList } from "@dev-mainsequence/command-center-sdk/feedback";
import { ResourcePicker, type ResourcePickerOption } from "@dev-mainsequence/command-center-sdk/views";
import { X } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from "react";

import {
  API_ENDPOINTS,
  createApiClient,
  normalizeSymbols,
  type Account,
  type ApiTransport,
  type Asset,
  type AssetClass,
  type AssetRegistrationOperation,
  type BarConfiguration,
  type DerivedUniverse,
  type JobSettings,
  type PortfolioConfiguration,
  type RebalanceConfiguration,
  type ResourceCollection,
  type SecretReference,
  type SignalConfiguration,
  type Universe,
} from "./api";

export type CreateKind = "asset" | "account" | "bars" | "universe" | "derived-universe" | "signal" | "rebalance" | "portfolio";

const TITLES: Record<CreateKind, string> = {
  asset: "Register Binance assets",
  account: "Register Binance account",
  bars: "Create Binance bars configuration",
  universe: "Create Asset Universe",
  "derived-universe": "Create Derived Universe",
  signal: "Create market-cap signal",
  rebalance: "Create rebalance configuration",
  portfolio: "Create market-cap portfolio",
};

function message(error: unknown): string {
  return error instanceof Error ? error.message : "The request failed.";
}

function path(pathname: string, uid: string): string {
  return `${pathname}/${encodeURIComponent(uid)}`;
}

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <header className="dialog__header">
          <div><span className="eyebrow">Binance Connectors</span><h2>{title}</h2></div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        {children}
      </section>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span className="field__label">{label}</span>{children}{hint ? <span className="field__hint">{hint}</span> : null}</label>;
}

function ErrorNotice({ error }: { error: string | null }) {
  return error ? <div className="notice notice--danger" role="alert">{error}</div> : null;
}

function Actions({ pending, submitLabel, onCancel, disabled = false, secondary }: { pending: boolean; submitLabel: string; onCancel: () => void; disabled?: boolean; secondary?: ReactNode }) {
  return <footer className="dialog__actions">{secondary}<span className="dialog__spacer" /><button className="button button--secondary" type="button" onClick={onCancel}>Cancel</button><button className="button button--primary" type="submit" disabled={pending || disabled}>{pending ? "Working…" : submitLabel}</button></footer>;
}

function useOptions<T>(transport: ApiTransport, endpoint: string, map: (item: T) => ResourcePickerOption, enabled = true) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setLoading(true);
    const separator = endpoint.includes("?") ? "&" : "?";
    createApiClient(transport).get<ResourceCollection<T>>(`${endpoint}${separator}limit=100&offset=0`, controller.signal)
      .then((response) => setItems(response.items))
      .catch((value: unknown) => { if (!controller.signal.aborted) setError(message(value)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [enabled, endpoint, transport]);
  return { items, options: items.map(map), loading, error };
}

const defaultJob = (): JobSettings => ({
  schedule_type: "interval",
  schedule_every: 1,
  schedule_period: "days",
  schedule_expression: null,
  schedule_timezone: null,
  schedule_start_time: null,
  cpu_request: "0.25",
  memory_request: "0.5",
  max_runtime_seconds: 3600,
  spot: false,
});

function JobFields({ value, onChange }: { value: JobSettings; onChange: (value: JobSettings) => void }) {
  const set = <K extends keyof JobSettings>(key: K, next: JobSettings[K]) => onChange({ ...value, [key]: next });
  return <fieldset className="form-section"><legend>Job schedule</legend><div className="form-grid form-grid--2">
    <Field label="Schedule type"><select value={value.schedule_type} onChange={(event) => {
      const schedule_type = event.target.value as JobSettings["schedule_type"];
      onChange({ ...value, schedule_type, schedule_every: schedule_type === "interval" ? 1 : null, schedule_period: schedule_type === "interval" ? "days" : null, schedule_expression: schedule_type === "crontab" ? "0 0 * * *" : null, schedule_timezone: schedule_type === "crontab" ? "UTC" : null });
    }}><option value="interval">Interval</option><option value="crontab">Crontab</option></select></Field>
    {value.schedule_type === "interval" ? <><Field label="Every"><input type="number" min="1" value={value.schedule_every ?? 1} onChange={(event) => set("schedule_every", Number(event.target.value))} /></Field><Field label="Period"><select value={value.schedule_period ?? "days"} onChange={(event) => set("schedule_period", event.target.value as JobSettings["schedule_period"])}><option value="minutes">Minutes</option><option value="hours">Hours</option><option value="days">Days</option></select></Field></> : <><Field label="Cron expression"><input value={value.schedule_expression ?? ""} onChange={(event) => set("schedule_expression", event.target.value)} placeholder="0 0 * * *" /></Field><Field label="Timezone"><input value={value.schedule_timezone ?? ""} onChange={(event) => set("schedule_timezone", event.target.value)} placeholder="UTC" /></Field></>}
    <Field label="CPU request"><input value={value.cpu_request} onChange={(event) => set("cpu_request", event.target.value)} /></Field>
    <Field label="Memory request"><input value={value.memory_request} onChange={(event) => set("memory_request", event.target.value)} /></Field>
    <Field label="Max runtime (seconds)"><input type="number" min="1" value={value.max_runtime_seconds} onChange={(event) => set("max_runtime_seconds", Number(event.target.value))} /></Field>
    <label className="check-field"><input type="checkbox" checked={value.spot} onChange={(event) => set("spot", event.target.checked)} /><span>Allow spot compute capacity</span></label>
  </div></fieldset>;
}

function AssetForm({ transport, onClose, onCreated }: FormProps) {
  const api = useMemo(() => createApiClient(transport), [transport]);
  const [assetClass, setAssetClass] = useState<AssetClass>("spot");
  const [symbols, setSymbols] = useState("BTCUSDT\nETHUSDT");
  const [attachPricing, setAttachPricing] = useState(true);
  const [operation, setOperation] = useState<AssetRegistrationOperation | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: "plan" | "execute") {
    setPending(true); setError(null);
    try {
      const request = { asset_class: assetClass, symbols: normalizeSymbols(symbols), attach_pricing_details: attachPricing, timeout: 30 };
      let current = await api.post<AssetRegistrationOperation>(API_ENDPOINTS.assetRegistrationOperations, { action, request });
      setOperation(current);
      while (current.status === "queued" || current.status === "running") {
        await new Promise((resolve) => window.setTimeout(resolve, Math.max(250, current.poll_after_ms || 750)));
        current = await api.get<AssetRegistrationOperation>(path(API_ENDPOINTS.assetRegistrationOperations, current.operation_uid));
        setOperation(current);
      }
      if (current.status === "failed") throw new Error(current.error?.message ?? `${action} failed.`);
      if (action === "execute") onCreated();
    } catch (value) { setError(message(value)); } finally { setPending(false); }
  }

  const canExecute = operation?.action === "plan" && operation.status === "succeeded" && operation.result?.can_register !== false;
  return <form onSubmit={(event) => { event.preventDefault(); void run(canExecute ? "execute" : "plan"); }}>
    <div className="dialog__body form-stack">
      <p className="dialog__intro">Resolve exact Binance instruments first, inspect the plan, then register canonical assets and optional pricing details.</p>
      <div className="form-grid form-grid--2"><Field label="Asset class"><select value={assetClass} onChange={(event) => { setAssetClass(event.target.value as AssetClass); setOperation(null); }}><option value="spot">Spot</option><option value="usdm-future">USD-M perpetual/future</option><option value="usdm-delivery-future">USD-M delivery future</option><option value="coinm-future">COIN-M future</option><option value="option">Option</option></select></Field><label className="check-field check-field--end"><input type="checkbox" checked={attachPricing} onChange={(event) => setAttachPricing(event.target.checked)} /><span>Attach pricing details</span></label></div>
      <Field label="Exact Binance symbols" hint="Separate symbols with commas, spaces, or new lines. Examples: BTCUSDT, ETHUSDT."><textarea rows={5} value={symbols} onChange={(event) => { setSymbols(event.target.value); setOperation(null); }} /></Field>
      {operation ? <div className="operation-panel"><div className="operation-panel__header"><strong>{operation.action === "plan" ? "Registration plan" : "Registration execution"}</strong><span className={`status-pill status-pill--${operation.status}`}>{operation.status}</span></div><ProgressStageList stages={operation.steps.map((step) => ({ id: step.key, label: step.label, description: step.message, status: step.status === "succeeded" ? "complete" : step.status === "running" ? "active" : step.status === "failed" ? "error" : "pending" }))} />{operation.result ? <pre className="result-summary">{JSON.stringify(operation.result, null, 2)}</pre> : null}</div> : null}
      <ErrorNotice error={error} />
    </div>
    <Actions pending={pending} submitLabel={canExecute ? "Register assets" : "Plan registration"} disabled={normalizeSymbols(symbols).length === 0} onCancel={onClose} />
  </form>;
}

interface FormProps { transport: ApiTransport; onClose: () => void; onCreated: () => void }

function AccountForm({ transport, onClose, onCreated }: FormProps) {
  const secrets = useOptions<SecretReference>(transport, API_ENDPOINTS.accountSecretReferences, (item) => ({ value: item.name, label: item.name }));
  const [name, setName] = useState(""); const [family, setFamily] = useState<"spot" | "usdm_futures">("spot");
  const [keySecret, setKeySecret] = useState<string | null>(null); const [apiSecret, setApiSecret] = useState<string | null>(null);
  const [pending, setPending] = useState(false); const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) { event.preventDefault(); if (!keySecret || !apiSecret) return; setPending(true); setError(null); try { const body = { account_name: name || null, account_family: family, environment: "live", api_key_secret_name: keySecret, api_secret_secret_name: apiSecret }; await createApiClient(transport).post(`${API_ENDPOINTS.accounts}/registration/preflight`, body); await createApiClient(transport).post<Account>(API_ENDPOINTS.accounts, body); onCreated(); } catch (value) { setError(message(value)); } finally { setPending(false); } }
  return <form onSubmit={submit}><div className="dialog__body form-stack"><p className="dialog__intro">The monitor stores Secret names only; Binance credentials remain in platform Secret storage.</p><Field label="Account name"><input value={name} onChange={(event) => setName(event.target.value)} placeholder="Treasury spot" /></Field><Field label="Account family"><select value={family} onChange={(event) => setFamily(event.target.value as typeof family)}><option value="spot">Spot</option><option value="usdm_futures">USD-M futures</option></select></Field><div className="form-grid form-grid--2"><Field label="API key Secret"><ResourcePicker fullWidth loading={secrets.loading} searchable options={secrets.options} value={keySecret} onValueChange={setKeySecret} placeholder="Select Secret" /></Field><Field label="API secret Secret"><ResourcePicker fullWidth loading={secrets.loading} searchable options={secrets.options} value={apiSecret} onValueChange={setApiSecret} placeholder="Select Secret" /></Field></div><ErrorNotice error={error ?? secrets.error} /></div><Actions pending={pending} submitLabel="Register account" disabled={!keySecret || !apiSecret} onCancel={onClose} /></form>;
}

function BarConfigurationForm({ transport, onClose, onCreated }: FormProps) {
  const [name, setName] = useState("Daily Binance trade bars");
  const [description, setDescription] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault(); setPending(true); setError(null);
    try {
      await createApiClient(transport).post<BarConfiguration>(API_ENDPOINTS.barConfigurations, {
        name, description: description || null, enabled, bar_kind: "trade_time", frequency_id: "1d",
      });
      onCreated();
    } catch (value) { setError(message(value)); } finally { setPending(false); }
  }
  return <form onSubmit={submit}><div className="dialog__body form-stack"><p className="dialog__intro">Create the reusable Binance market-data profile portfolios select. The backend resolves its shared TimeIndexMetaTable internally.</p><Field label="Configuration name"><input required value={name} onChange={(event) => setName(event.target.value)} /></Field><Field label="Description"><textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} /></Field><div className="form-grid form-grid--2"><Field label="Bar kind"><input value="Trade time" disabled /></Field><Field label="Frequency"><input value="1 day" disabled /></Field></div><label className="check-field"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /><span>Enable configuration</span></label><ErrorNotice error={error} /></div><Actions pending={pending} submitLabel="Create bars configuration" disabled={!name.trim()} onCancel={onClose} /></form>;
}

function UniverseForm({ transport, onClose, onCreated }: FormProps) {
  const [name, setName] = useState("Top crypto by market cap");
  const [topN, setTopN] = useState(25);
  const [excludeStablecoins, setExcludeStablecoins] = useState(true);
  const [excludedCurrencySymbols, setExcludedCurrencySymbols] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault(); setPending(true); setError(null);
    try {
      await createApiClient(transport).post<Universe>(API_ENDPOINTS.universes, {
        name,
        source_kind: "market_cap",
        provider: "coinlore",
        top_n: topN,
        denomination: "USD",
        exclude_stablecoins: excludeStablecoins,
        excluded_currency_symbols: normalizeSymbols(excludedCurrencySymbols),
      });
      onCreated();
    } catch (value) { setError(message(value)); } finally { setPending(false); }
  }
  return <form onSubmit={submit}><div className="dialog__body form-stack"><p className="dialog__intro">Define one durable market-cap Universe. The provider recipe is stored internally, and membership is populated from the Universe actions.</p><Field label="Universe name"><input required value={name} onChange={(event) => setName(event.target.value)} /></Field><div className="form-grid form-grid--2"><Field label="Top N currencies"><input type="number" min="1" max="2000" value={topN} onChange={(event) => setTopN(Number(event.target.value))} /></Field><Field label="Denomination"><input value="USD" disabled /></Field></div><Field label="Excluded currency symbols" hint="Optional. Separate symbols with commas, spaces, or new lines; for example DOGE, XRP."><textarea rows={3} value={excludedCurrencySymbols} onChange={(event) => setExcludedCurrencySymbols(event.target.value)} placeholder="DOGE, XRP" /></Field><label className="check-field"><input type="checkbox" checked={excludeStablecoins} onChange={(event) => setExcludeStablecoins(event.target.checked)} /><span>Exclude stablecoins</span></label><ErrorNotice error={error} /></div><Actions pending={pending} submitLabel="Create Universe" disabled={!name.trim() || topN < 1 || topN > 2000} onCancel={onClose} /></form>;
}

function DerivedUniverseForm({ transport, onClose, onCreated }: FormProps) {
  const universes = useOptions<Universe>(transport, API_ENDPOINTS.universes, (item) => ({
    value: item.uid,
    label: item.display_name,
    subtitle: item.source_kind === "stablecoins"
      ? "Quote-asset registry"
      : String(item.asset_count) + " currencies · top " + String(item.top_n),
    disabled: item.is_locked || item.source_kind === "stablecoins",
  }));
  const assets = useOptions<Asset>(transport, API_ENDPOINTS.currencyAssets, (item) => ({
    value: item.uid,
    label: item.display_symbol ?? item.binance_symbol,
    subtitle: item.unique_identifier,
  }));
  const [name, setName] = useState("USDT USD-M perpetual Universe");
  const [sourceUniverseUid, setSourceUniverseUid] = useState<string | null>(null);
  const [targetType, setTargetType] = useState<DerivedUniverse["target_type"]>("usdm_perpetual");
  const [quoteAssetUid, setQuoteAssetUid] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!sourceUniverseUid || (targetType === "usdm_perpetual" && !quoteAssetUid)) return;
    setPending(true);
    setError(null);
    try {
      await createApiClient(transport).post<DerivedUniverse>(API_ENDPOINTS.derivedUniverses, {
        name,
        source_universe_uid: sourceUniverseUid,
        target_type: targetType,
        valuation_quote_asset_uid: targetType === "usdm_perpetual" ? quoteAssetUid : null,
      });
      onCreated();
    } catch (value) {
      setError(message(value));
    } finally {
      setPending(false);
    }
  }

  return <form onSubmit={submit}>
    <div className="dialog__body form-stack">
      <p className="dialog__intro">Bridge every eligible member of a ranked currency Universe into the exact Assets a signal and portfolio will hold. Futures eligibility is verified from the current Binance exchange metadata.</p>
      <Field label="Derived Universe name"><input required value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field label="Source Universe"><ResourcePicker ariaLabel="Source Universe" fullWidth searchable loading={universes.loading} options={universes.options} value={sourceUniverseUid} onValueChange={setSourceUniverseUid} placeholder="Select an unlocked currency Universe" /></Field>
      <Field label="Target assets"><select value={targetType} onChange={(event) => setTargetType(event.target.value as DerivedUniverse["target_type"])}><option value="base_currency">Base currencies</option><option value="usdm_perpetual">Binance USD-M perpetual Futures</option></select></Field>
      {targetType === "usdm_perpetual" ? <Field label="Futures quote asset" hint="Only currently TRADING linear USD-M perpetuals quoted and margined in this currency are eligible."><ResourcePicker ariaLabel="Futures quote asset" fullWidth searchable loading={assets.loading} options={assets.options} value={quoteAssetUid} onValueChange={setQuoteAssetUid} placeholder="Select a quote currency, for example USDT" /></Field> : null}
      <ErrorNotice error={error ?? universes.error ?? assets.error} />
    </div>
    <Actions pending={pending} submitLabel="Create Derived Universe" disabled={!name.trim() || !sourceUniverseUid || (targetType === "usdm_perpetual" && !quoteAssetUid)} onCancel={onClose} />
  </form>;
}

function SignalForm({ transport, onClose, onCreated }: FormProps) {
  const derivedUniverses = useOptions<DerivedUniverse>(transport, API_ENDPOINTS.derivedUniverses, (item) => ({ value: item.uid, label: item.display_name, subtitle: `${item.asset_count} ${item.target_type === "usdm_perpetual" ? "Futures" : "currencies"}`, disabled: item.is_locked }));
  const [name, setName] = useState("Daily market-cap signal"); const [description, setDescription] = useState(""); const [derivedUniverseUid, setDerivedUniverseUid] = useState<string | null>(null); const [fill, setFill] = useState(172800); const [job, setJob] = useState(defaultJob); const [pending, setPending] = useState(false); const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) { event.preventDefault(); if (!derivedUniverseUid) return; setPending(true); setError(null); try { await createApiClient(transport).post<SignalConfiguration>(API_ENDPOINTS.signalJobs, { name, description: description || null, derived_universe_uid: derivedUniverseUid, weighting_method: "market_cap", maximum_forward_fill_seconds: fill, job }); onCreated(); } catch (value) { setError(message(value)); } finally { setPending(false); } }
  return <form onSubmit={submit}><div className="dialog__body form-stack"><p className="dialog__intro">The signal reads market-cap observations from the source Universe and publishes weights for the Derived Universe's materialized target Assets.</p><Field label="Signal name"><input required value={name} onChange={(event) => setName(event.target.value)} /></Field><Field label="Description"><textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} /></Field><Field label="Unlocked Derived Universe"><ResourcePicker ariaLabel="Unlocked Derived Universe" fullWidth searchable loading={derivedUniverses.loading} options={derivedUniverses.options} value={derivedUniverseUid} onValueChange={setDerivedUniverseUid} placeholder="Select Derived Universe" /></Field><Field label="Maximum forward fill (seconds)"><input type="number" min="1" value={fill} onChange={(event) => setFill(Number(event.target.value))} /></Field><JobFields value={job} onChange={setJob} /><ErrorNotice error={error ?? derivedUniverses.error} /></div><Actions pending={pending} submitLabel="Create signal" disabled={!name.trim() || !derivedUniverseUid} onCancel={onClose} /></form>;
}

function RebalanceForm({ transport, onClose, onCreated }: FormProps) {
  const [name, setName] = useState("Daily crypto close"); const [description, setDescription] = useState(""); const [event, setEvent] = useState<"market_open" | "market_close">("market_close"); const [cadence, setCadence] = useState<"every_session" | "weekly">("every_session"); const [weekday, setWeekday] = useState(0); const [offset, setOffset] = useState(0); const [pending, setPending] = useState(false); const [error, setError] = useState<string | null>(null);
  async function submit(submitEvent: FormEvent) { submitEvent.preventDefault(); setPending(true); setError(null); try { await createApiClient(transport).post<RebalanceConfiguration>(API_ENDPOINTS.rebalanceConfigurations, { name, description: description || null, strategy: "calendar_event_signal", calendar_identifier: "CRYPTO_24_7", session_label: "regular", rebalance_event: event, event_offset_seconds: offset, rebalance_cadence: cadence, rebalance_weekday: weekday }); onCreated(); } catch (value) { setError(message(value)); } finally { setPending(false); } }
  return <form onSubmit={submit}><div className="dialog__body form-stack"><p className="dialog__intro">Rebalance events use the CRYPTO_24_7 calendar and remain independent from market-cap signal generation.</p><Field label="Configuration name"><input required value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="Description"><textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field><div className="form-grid form-grid--2"><Field label="Event"><select value={event} onChange={(e) => setEvent(e.target.value as typeof event)}><option value="market_close">Market close</option><option value="market_open">Market open</option></select></Field><Field label="Cadence"><select value={cadence} onChange={(e) => setCadence(e.target.value as typeof cadence)}><option value="every_session">Every session</option><option value="weekly">Weekly</option></select></Field>{cadence === "weekly" ? <Field label="Weekday (0=Monday)"><input type="number" min="0" max="6" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} /></Field> : null}<Field label="Event offset (seconds)"><input type="number" value={offset} onChange={(e) => setOffset(Number(e.target.value))} /></Field></div><ErrorNotice error={error} /></div><Actions pending={pending} submitLabel="Create rebalance" disabled={!name.trim()} onCancel={onClose} /></form>;
}

function PortfolioForm({ transport, onClose, onCreated }: FormProps) {
  const signals = useOptions<SignalConfiguration>(transport, API_ENDPOINTS.signalJobs, (item) => ({ value: item.uid, label: item.name, subtitle: item.latest_run_status ?? item.lifecycle_state }));
  const derivedUniverses = useOptions<DerivedUniverse>(transport, API_ENDPOINTS.derivedUniverses, (item) => ({ value: item.uid, label: item.display_name }));
  const rebalances = useOptions<RebalanceConfiguration>(transport, API_ENDPOINTS.rebalanceConfigurations, (item) => ({ value: item.uid, label: item.name, subtitle: `${item.rebalance_cadence} · ${item.rebalance_event}` }));
  const assets = useOptions<Asset>(transport, API_ENDPOINTS.currencyAssets, (item) => ({ value: item.uid, label: item.display_symbol ?? item.binance_symbol, subtitle: item.unique_identifier }));
  const bars = useOptions<BarConfiguration>(transport, `${API_ENDPOINTS.barConfigurations}?enabled=true`, (item) => ({ value: item.uid, label: item.name, subtitle: `${item.bar_kind.replace("_", " ")} · ${item.frequency_id}` }));
  const api = useMemo(() => createApiClient(transport), [transport]);
  const [name, setName] = useState("USDT market-cap portfolio");
  const [description, setDescription] = useState("");
  const [signalUid, setSignalUid] = useState<string | null>(null);
  const [rebalanceUid, setRebalanceUid] = useState<string | null>(null);
  const [barsUid, setBarsUid] = useState<string | null>(null);
  const [quoteAssetUid, setQuoteAssetUid] = useState<string | null>(null);
  const [initialNav, setInitialNav] = useState(1_000_000);
  const [staleness, setStaleness] = useState(86400);
  const [fee, setFee] = useState(0.00018);
  const [failMissing, setFailMissing] = useState(true);
  const [job, setJob] = useState(defaultJob);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSignal = signals.items.find((item) => item.uid === signalUid);
  const selectedDerivedUniverse = derivedUniverses.items.find(
    (item) => item.uid === selectedSignal?.derived_universe_uid,
  );
  const requiresInitialNav = selectedDerivedUniverse?.target_type === "usdm_perpetual";

  useEffect(() => {
    if (selectedDerivedUniverse?.valuation_quote_asset_uid) {
      setQuoteAssetUid(selectedDerivedUniverse.valuation_quote_asset_uid);
    }
  }, [selectedDerivedUniverse?.valuation_quote_asset_uid]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!signalUid || !rebalanceUid || !barsUid || !quoteAssetUid) return;
    setPending(true);
    setError(null);
    try {
      await api.post<PortfolioConfiguration>(API_ENDPOINTS.portfolioConfigurations, {
        name,
        description: description || null,
        signal_configuration_uid: signalUid,
        bars_configuration_uid: barsUid,
        rebalance_configuration_uid: rebalanceUid,
        valuation_quote_asset_uid: quoteAssetUid,
        initial_nav: requiresInitialNav ? initialNav : null,
        upsample_frequency_id: "1d",
        intraday_bar_interpolation_rule: "ffill",
        valuation_column: "close",
        valuation_maximum_staleness_seconds: staleness,
        fail_on_missing_prices: failMissing,
        commission_fee: fee,
        job,
      });
      onCreated();
    } catch (value) {
      setError(message(value));
    } finally {
      setPending(false);
    }
  }

  return <form onSubmit={submit}>
    <div className="dialog__body form-stack">
      <p className="dialog__intro">Combine a Derived-Universe signal with valuation and rebalance settings. The Derived Universe owns whether the portfolio holds currencies or Binance USD-M perpetual Futures.</p>
      <Field label="Portfolio name"><input required value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field label="Description"><textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
      <div className="form-grid form-grid--2">
        <Field label="Market-cap signal"><ResourcePicker ariaLabel="Market-cap signal" fullWidth searchable loading={signals.loading} options={signals.options} value={signalUid} onValueChange={setSignalUid} placeholder="Select signal" /></Field>
        <Field label="Rebalance configuration"><ResourcePicker fullWidth searchable loading={rebalances.loading} options={rebalances.options} value={rebalanceUid} onValueChange={setRebalanceUid} placeholder="Select rebalance" /></Field>
      </div>
      <Field label="Binance bars configuration"><ResourcePicker fullWidth searchable loading={bars.loading} options={bars.options} value={barsUid} onValueChange={setBarsUid} placeholder="Select bars configuration" /></Field>
      <div className="form-grid form-grid--2">
        <Field label="Held assets"><input disabled value={selectedDerivedUniverse ? (selectedDerivedUniverse.target_type === "usdm_perpetual" ? "Binance USD-M perpetual Futures" : "Base currencies") : "Select a market-cap signal"} /></Field>
        <Field label="Valuation quote asset"><ResourcePicker ariaLabel="Valuation quote asset" fullWidth searchable loading={assets.loading} options={assets.options} value={quoteAssetUid} onValueChange={setQuoteAssetUid} placeholder="Select quote asset (for example USDT)" /></Field>
      </div>
      {requiresInitialNav ? <Field label="Initial NAV" hint="Opening valuation-currency cash used to size exact Future quantities."><input type="number" min="0.00000001" step="any" required value={initialNav} onChange={(event) => setInitialNav(Number(event.target.value))} /></Field> : null}
      <div className="form-grid form-grid--2">
        <Field label="Maximum price staleness (seconds)"><input type="number" min="1" value={staleness} onChange={(event) => setStaleness(Number(event.target.value))} /></Field>
        <Field label="Commission fee"><input type="number" min="0" step="0.00001" value={fee} onChange={(event) => setFee(Number(event.target.value))} /></Field>
      </div>
      <label className="check-field"><input type="checkbox" checked={failMissing} onChange={(event) => setFailMissing(event.target.checked)} /><span>Fail when required prices are missing</span></label>
      <JobFields value={job} onChange={setJob} />
      <ErrorNotice error={error ?? signals.error ?? derivedUniverses.error ?? rebalances.error ?? bars.error ?? assets.error} />
    </div>
    <Actions pending={pending} submitLabel="Create portfolio" disabled={!name.trim() || !signalUid || !rebalanceUid || !barsUid || !quoteAssetUid || (requiresInitialNav && initialNav <= 0)} onCancel={onClose} />
  </form>;
}

export function CreateDialog({ kind, transport, onClose, onCreated }: { kind: CreateKind; transport: ApiTransport; onClose: () => void; onCreated: () => void }) {
  const props = { transport, onClose, onCreated };
  return <Dialog title={TITLES[kind]} onClose={onClose}>{kind === "asset" ? <AssetForm {...props} /> : kind === "account" ? <AccountForm {...props} /> : kind === "bars" ? <BarConfigurationForm {...props} /> : kind === "universe" ? <UniverseForm {...props} /> : kind === "derived-universe" ? <DerivedUniverseForm {...props} /> : kind === "signal" ? <SignalForm {...props} /> : kind === "rebalance" ? <RebalanceForm {...props} /> : <PortfolioForm {...props} />}</Dialog>;
}
