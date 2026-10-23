export const API_ENDPOINTS = {
  health: "/health",
  configuration: "/v1/project-state/configuration",
  capabilities: "/v1/project-state/capabilities",
  assets: "/v1/assets",
  currencyAssets: "/v1/assets/currencies",
  assetDiscovery: "/v1/assets/discovery",
  assetRegistrationOperations: "/v1/assets/registration/operations",
  accounts: "/v1/accounts",
  accountDiscovery: "/v1/accounts/discovery",
  barConfigurations: "/v1/market-data/bar-configurations",
  barConfigurationDiscovery: "/v1/market-data/bar-configurations/discovery",
  universes: "/v1/universes",
  universeDiscovery: "/v1/universes/discovery",
  derivedUniverses: "/v1/derived-universes",
  derivedUniverseDiscovery: "/v1/derived-universes/discovery",
  signalJobs: "/v1/signal-jobs",
  signalJobDiscovery: "/v1/signal-jobs/discovery",
  rebalanceConfigurations: "/v1/portfolio-rebalance-configurations",
  rebalanceConfigurationDiscovery: "/v1/portfolio-rebalance-configurations/discovery",
  portfolioConfigurations: "/v1/portfolio-configurations",
  portfolioConfigurationDiscovery: "/v1/portfolio-configurations/discovery",
  portfolioCapabilities: "/v1/portfolio-configurations/capabilities",
} as const;

export interface HealthResponse {
  status: "ok";
}

export interface ApiTransport {
  request<T>(path: string, init?: RequestInit): Promise<T>;
}

export interface PageInfo {
  pageIndex: number;
  pageSize: number;
  totalItems: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ResourceCollection<T> {
  items: T[];
  pageInfo: PageInfo;
}

export interface ProjectConfiguration {
  api_version: string;
  provider: "binance";
  ms_markets_version: string;
  supported_account_families: string[];
  supported_asset_classes: string[];
  request_user_uid: string | null;
  registered_account_count: number;
  registered_asset_count: number;
}

export interface Asset {
  uid: string;
  unique_identifier: string;
  binance_symbol: string;
  display_symbol: string | null;
  asset_family: string;
  asset_kind: string;
  asset_type: string;
  status: string | null;
  last_seen_at: string | null;
  [key: string]: unknown;
}

export type AssetClass =
  | "spot"
  | "option"
  | "usdm-future"
  | "usdm-delivery-future"
  | "coinm-future";

export interface AssetRegistrationRequest {
  asset_class: AssetClass;
  symbols: string[];
  attach_pricing_details: boolean;
  timeout: number;
}

export type OperationStatus = "queued" | "running" | "succeeded" | "failed";

export interface OperationStep {
  key: string;
  label: string;
  status: "pending" | "running" | "succeeded" | "failed" | "skipped";
  message: string | null;
}

export interface AssetRegistrationOperation {
  operation_uid: string;
  action: "plan" | "execute";
  status: OperationStatus;
  current_step: string | null;
  steps: OperationStep[];
  request: AssetRegistrationRequest;
  result: Record<string, unknown> | null;
  error: { code: string; message: string; retryable: boolean } | null;
  poll_after_ms: number;
}

export interface Account {
  uid: string;
  account_uid: string;
  unique_identifier: string;
  account_name: string;
  account_family: "spot" | "usdm_futures";
  is_paper: boolean;
  account_is_active: boolean;
  /** sha256(api_key)[:16]; the only credential-derived value the API returns (ADR 0021). */
  api_key_fingerprint: string | null;
  has_credentials: boolean;
  credentials_updated_at: string | null;
  credentials_updated_by_user_uid: string | null;
  can_trade: boolean | null;
  snapshot_time: string | null;
}

export interface Holding {
  time_index: string;
  account_uid: string;
  asset_identifier: string;
  asset_uid: string | null;
  holdings_set_uid: string;
  quantity: number | null;
  direction: 1 | -1;
}

export interface BarConfiguration {
  uid: string;
  name: string;
  description: string | null;
  enabled: boolean;
  bar_kind: "trade_time";
  frequency_id: "1d";
  created_at: string;
  updated_at: string;
}

export interface BarConfigurationResolution {
  configuration: BarConfiguration;
  dataset_identifier: string;
  cadence: string;
  columns: string[];
}

export interface Universe {
  uid: string;
  asset_category_uid: string;
  display_name: string;
  name: string;
  source_kind: string;
  provider: string;
  top_n: number;
  denomination: string;
  exclude_stablecoins: boolean;
  excluded_currency_symbols: string[];
  is_locked: boolean;
  asset_count: number;
  asset_category: { uid?: string; unique_identifier?: string; display_name?: string };
  created_at: string;
  updated_at: string;
}

export interface DerivedUniverse {
  uid: string;
  name: string;
  display_name: string;
  source_universe_uid: string;
  target_type: "base_currency" | "usdm_perpetual";
  valuation_quote_asset_uid: string | null;
  asset_category_uid: string;
  asset_count: number;
  mapping_count: number;
  asset_category: { uid?: string; unique_identifier?: string; display_name?: string };
  is_locked: boolean;
  last_materialized_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DerivedUniverseMapping {
  uid: string;
  derived_universe_uid: string;
  source_asset_identifier: string;
  target_asset_identifier: string;
  provider_rank: number;
  is_active: boolean;
  binance_symbol: string | null;
  contract_size: number | null;
  quantity_step: number | null;
  contract_unit: string | null;
  settlement_asset_identifier: string | null;
  execution_terms_revision: string | null;
  selected_at: string;
}

export type ScheduleType = "interval" | "crontab";

/**
 * A JobRun status as binance-connectors reports it: upper case, with COMPLETE, COMPLETED and
 * SUCCESS read as SUCCEEDED and ERROR as FAILED. Other platform statuses pass through.
 */
export type JobRunStatusValue = "QUEUED" | "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | (string & {});

/**
 * A signal configuration's state. `provisioning` until the binance-connectors push creates the
 * kind's workflow-declared Job; then `ready` while the configuration is in the Job's scheduled
 * run, and `paused` otherwise.
 */
export type ConfigurationLifecycleState = "provisioning" | "ready" | "paused";

export function lifecycleLabel(state: ConfigurationLifecycleState): string {
  return state === "provisioning" ? "Awaiting workflow push" : state === "ready" ? "Ready" : "Paused";
}

export function lifecycleTone(state: ConfigurationLifecycleState): "success" | "warning" | "neutral" {
  return state === "ready" ? "success" : state === "provisioning" ? "warning" : "neutral";
}

/** Shown for a configuration's Job before the binance-connectors push has created it. */
export const JOB_AWAITING_PUSH = "Created by the binance-connectors push";

/**
 * The Job that runs every configuration of one kind. binance-connectors declares it in its
 * workflow file (its ADR 0018), so schedule and compute are read-only here.
 */
export interface RuntimeJob {
  uid: string;
  schedule_type: ScheduleType | null;
  schedule_every: number | null;
  schedule_period: "seconds" | "minutes" | "hours" | "days" | null;
  schedule_expression: string | null;
  schedule_timezone: string | null;
  schedule_start_time: string | null;
  cpu_request: string | null;
  memory_request: string | null;
  max_runtime_seconds: number | null;
  spot: boolean;
  image_status: string | null;
  automatic_deployment: boolean;
}

export interface SignalConfiguration {
  uid: string;
  name: string;
  description: string | null;
  universe_uid: string;
  derived_universe_uid: string | null;
  weighting_method: "market_cap";
  maximum_forward_fill_seconds: number;
  scheduled: boolean;
  job_uid: string | null;
  signal_uid: string;
  job: RuntimeJob | null;
  lifecycle_state: ConfigurationLifecycleState;
  latest_run_status: JobRunStatusValue | null;
  latest_run_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SignalObservationAsset {
  asset_identifier: string;
  symbol?: string | null;
  name?: string | null;
  weights: Array<number | null>;
}

export interface SignalObservations {
  configuration_uid: string;
  signal_uid: string;
  observation_count: number;
  asset_count: number;
  time_indexes: string[];
  assets: SignalObservationAsset[];
}

export interface RebalanceConfiguration {
  uid: string;
  name: string;
  description: string | null;
  strategy: "calendar_event_signal";
  calendar_identifier: string;
  session_label: string;
  rebalance_event: "market_open" | "market_close";
  event_offset_seconds: number;
  rebalance_cadence: "every_session" | "weekly";
  rebalance_weekday: number;
  created_at: string;
  updated_at: string;
}

export interface PortfolioConfiguration {
  uid: string;
  name: string;
  description: string | null;
  signal_configuration_uid: string;
  signal_uid: string;
  bars_configuration_uid: string;
  rebalance_configuration_uid: string;
  valuation_quote_asset_uid: string;
  exposure_type: "spot_currency" | "usdm_perpetual";
  initial_nav: number | null;
  source_signal_uid: string;
  portfolio_signal_uid: string | null;
  funding_dataset_identifier: string | null;
  upsample_frequency_id: "1d";
  intraday_bar_interpolation_rule: "ffill";
  valuation_column: string;
  valuation_maximum_staleness_seconds: number;
  fail_on_missing_prices: boolean;
  commission_fee: number;
  rebalance_strategy: string;
  /** The ms-markets Portfolio the portfolio Job maintains; null until its first run creates it. */
  portfolio_uid: string | null;
  scheduled: boolean;
  job_uid: string | null;
  job: RuntimeJob | null;
  latest_run_status: JobRunStatusValue | null;
  latest_run_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DerivedUniverseTargetCapability {
  value: "base_currency" | "usdm_perpetual";
  label: string;
  availability: "available" | "blocked";
  requires_initial_nav: boolean;
  held_asset_type: "currency" | "future";
  funding_enabled: boolean;
  funding_dataset_identifier?: string;
  blocker?: string | null;
}

export interface PortfolioCapabilities {
  portfolio_exposure_is_inferred: true;
  derived_universe_target_types: DerivedUniverseTargetCapability[];
  user_supplied_time_index_meta_table_uids: false;
}

/** The answer to `POST …/actions/run` (HTTP 202); `status_url` reads the run's status. */
export interface JobRunAccepted {
  configuration_uid: string;
  job_uid: string;
  job_run_uid: string;
  status: JobRunStatusValue;
  status_url: string;
  poll_after_ms: number;
}

interface JobRunFields {
  uid: string;
  job_uid: string;
  job_name: string;
  configuration_uid: string | null;
  status: JobRunStatusValue;
  execution_start: string | null;
  execution_end: string | null;
  commit_hash: string | null;
  runtime_image_uid: string | null;
  runtime_image_digest: string | null;
  command_args: string[];
  logs_url: string | null;
}

/** One run in a configuration's `GET …/{uid}/runs` list. */
export interface ConfigurationJobRun extends JobRunFields {
  failure_message: string | null;
}

/** `GET /v1/operations/job-runs/{uid}`: the `status_url` of an accepted run. */
export interface JobRunStatus extends JobRunFields {
  error: { code: "job_run_failed"; message: string; retryable: boolean } | null;
}

export class ApiResponseError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiResponseError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readErrorDetail(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  if (typeof payload.detail === "string") return payload.detail;
  if (isRecord(payload.detail)) {
    if (typeof payload.detail.message === "string") return payload.detail.message;
    if (typeof payload.detail.detail === "string") return payload.detail.detail;
  }
  if (!Array.isArray(payload.detail)) return null;
  const messages = payload.detail.flatMap((entry) =>
    isRecord(entry) && typeof entry.msg === "string" ? [entry.msg] : [],
  );
  return messages.length ? messages.join("; ") : null;
}

export async function readApiResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      throw new ApiResponseError(response.status, "The API returned malformed JSON.");
    }
  }
  if (!response.ok) {
    throw new ApiResponseError(
      response.status,
      readErrorDetail(payload) ?? `The API request failed with status ${response.status}.`,
    );
  }
  return payload as T;
}

export function createApiClient(transport: ApiTransport) {
  return {
    get<T>(path: string, signal?: AbortSignal) {
      return transport.request<T>(path, { method: "GET", signal });
    },
    post<T>(path: string, body: unknown = {}, signal?: AbortSignal) {
      return transport.request<T>(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
    },
    patch<T>(path: string, body: unknown, signal?: AbortSignal) {
      return transport.request<T>(path, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
    },
    delete<T>(path: string, signal?: AbortSignal) {
      return transport.request<T>(path, { method: "DELETE", signal });
    },
  };
}

export function normalizeSymbols(value: string): string[] {
  return [...new Set(value.split(/[\s,]+/).map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))];
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "Never";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function formatNumber(value: number | null | undefined, maximumFractionDigits = 4): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(undefined, { maximumFractionDigits }).format(value);
}
