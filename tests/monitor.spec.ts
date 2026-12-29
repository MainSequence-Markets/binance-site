import { randomUUID } from "node:crypto";
import { expect, test, type Page, type Route } from "@playwright/test";
import { assertCommandCenterPageLayout, COMMAND_CENTER_LAYOUT_VIEWPORTS } from "@dev-mainsequence/command-center-sdk/layout/testing";
import { buildThemeCssVariableMap, quartzLightTheme } from "@dev-mainsequence/command-center-sdk/theme";

const pageInfo = { pageIndex: 0, pageSize: 25, totalItems: 1, hasNextPage: false, hasPreviousPage: false };
const asset = { uid: "asset-btcusdt", unique_identifier: "binance_spot_BTCUSDT", binance_symbol: "BTCUSDT", display_symbol: "BTC/USDT", asset_family: "spot", asset_kind: "pair", asset_type: "binance-spot", status: "TRADING", last_seen_at: "2026-09-09T12:00:00Z" };
const bars = { uid: "bars-config-1", name: "Daily Binance trade bars", description: "Canonical portfolio prices", enabled: true, bar_kind: "trade_time", frequency_id: "1d", created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const universe = { uid: "universe-top-25", asset_category_uid: "category-top-25", display_name: "Top 25 crypto currencies", name: "top-25-crypto", source_kind: "market_cap", provider: "coinlore", top_n: 25, denomination: "USD", exclude_stablecoins: true, excluded_currency_symbols: ["DOGE", "XRP"], is_locked: false, asset_count: 23, asset_category: { uid: "category-top-25", unique_identifier: "crypto_top_25", display_name: "Top 25 crypto" }, created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const stablecoinUniverse = { uid: "universe-stablecoins", asset_category_uid: "category-stablecoins", display_name: "Stablecoins", name: "Stablecoins", source_kind: "stablecoins", provider: "manual", top_n: 1, denomination: "USD", exclude_stablecoins: false, excluded_currency_symbols: [], is_locked: false, asset_count: 1, asset_category: { uid: "category-stablecoins", unique_identifier: "stablecoins", display_name: "Stablecoins" }, created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const quoteAsset = { uid: "asset-usdt", unique_identifier: "USDT__BINANCE", binance_symbol: "USDT", display_symbol: "USDT", asset_family: "currency", asset_kind: "currency", asset_type: "currency", status: "ACTIVE", last_seen_at: "2026-09-09T12:00:00Z" };
const derivedUniverse = { uid: "derived-top-25-usdt", name: "Top 25 USD-M perpetuals", display_name: "Top 25 USD-M perpetuals", source_universe_uid: universe.uid, target_type: "usdm_perpetual", valuation_quote_asset_uid: quoteAsset.uid, asset_category_uid: "category-derived-top-25", asset_count: 25, mapping_count: 25, asset_category: { uid: "category-derived-top-25", unique_identifier: "derived_top_25", display_name: "Top 25 USD-M perpetuals" }, is_locked: false, last_materialized_at: "2026-09-09T12:00:00Z", created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const derivedMapping = { uid: "mapping-btc", derived_universe_uid: derivedUniverse.uid, source_asset_identifier: "BTC__BINANCE", target_asset_identifier: "BTC/USDT__BINANCE_FUTURES", provider_rank: 1, is_active: true, binance_symbol: "BTCUSDT", contract_size: 1, quantity_step: 0.001, contract_unit: "BTC", settlement_asset_identifier: quoteAsset.unique_identifier, execution_terms_revision: "fixture", selected_at: "2026-09-09T12:00:00Z" };
// binance-connectors reports the kind's workflow-declared Job (its ADR 0018); configurations only choose `scheduled`.
const sharedJob = { schedule_type: "crontab", schedule_every: null, schedule_period: null, schedule_timezone: "UTC", schedule_start_time: null, cpu_request: "0.25", memory_request: "0.5", max_runtime_seconds: 3600, spot: false, image_status: "ready", automatic_deployment: true };
const signal = { uid: "signal-config-1", name: "Daily market-cap signal", description: "Top 25 weights", universe_uid: universe.uid, derived_universe_uid: derivedUniverse.uid, weighting_method: "market_cap", maximum_forward_fill_seconds: 172800, scheduled: true, job_uid: "job-signal-1", signal_uid: "signal-1", job: { ...sharedJob, uid: "job-signal-1", schedule_expression: "30 0 * * *" }, lifecycle_state: "ready", latest_run_status: "SUCCEEDED", latest_run_at: "2026-09-09T12:00:00Z", created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const rebalance = { uid: "rebalance-1", name: "Daily crypto close", description: null, strategy: "calendar_event_signal", calendar_identifier: "CRYPTO_24_7", session_label: "regular", rebalance_event: "market_close", event_offset_seconds: 0, rebalance_cadence: "every_session", rebalance_weekday: 0, created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const portfolio = { uid: "portfolio-1", name: "USDT market-cap portfolio", description: null, signal_configuration_uid: signal.uid, signal_uid: signal.signal_uid, source_signal_uid: signal.signal_uid, portfolio_signal_uid: signal.signal_uid, bars_configuration_uid: bars.uid, rebalance_configuration_uid: rebalance.uid, valuation_quote_asset_uid: "asset-usdt", exposure_type: "spot_currency", initial_nav: null, funding_dataset_identifier: null, upsample_frequency_id: "1d", intraday_bar_interpolation_rule: "ffill", valuation_column: "close", valuation_maximum_staleness_seconds: 86400, fail_on_missing_prices: true, commission_fee: 0.00018, rebalance_strategy: "calendar_event_signal", portfolio_uid: null, scheduled: true, job_uid: "job-portfolio-1", job: { ...sharedJob, uid: "job-portfolio-1", schedule_expression: "0 2 * * *" }, latest_run_status: null, latest_run_at: null, created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };

// GET …/runs lists runs as binance-connectors shapes them (ConfigurationJobRun), with failure_message;
// only GET /v1/operations/job-runs/{uid} turns that into `error`.
const failedPortfolioRun = { uid: "run-portfolio-failed", job_uid: portfolio.job_uid, job_name: "Binance Market Cap Portfolio", configuration_uid: portfolio.uid, status: "FAILED", execution_start: "2026-09-09T02:00:00Z", execution_end: "2026-09-09T02:03:00Z", commit_hash: "4416e3a36135", runtime_image_uid: null, runtime_image_digest: null, command_args: ["--configuration-uid", portfolio.uid], logs_url: null, failure_message: "The failed JobRun did not complete." };
// Until the binance-connectors push creates the shared signal Job, a configuration has no Job.
const provisioningSignal = { ...signal, job_uid: null, job: null, lifecycle_state: "provisioning", latest_run_status: null, latest_run_at: null };

// The list columns binance-connectors discovers for signals and portfolios, as its resource_discovery()
// emits them: ids with `-`, the field as value_path. The SDK renders exactly these columns.
function apiColumns(fields: Array<[field: string, header: string, dataType?: string]>) {
  return fields.map(([field, header, dataType]) => ({ id: field.replaceAll("_", "-"), header, value_path: field, data_type: dataType ?? "text", default_visible: true, hideable: field !== "name" }));
}
const signalColumns = apiColumns([["name", "Signal"], ["signal_uid", "Signal UID"], ["lifecycle_state", "State"], ["latest_run_status", "Last Run"], ["latest_run_at", "Last Run At", "datetime"]]);
const portfolioColumns = apiColumns([["name", "Portfolio"], ["exposure_type", "Exposure"], ["source_signal_uid", "Source Signal UID"], ["rebalance_strategy", "Rebalance"], ["latest_run_status", "Last Run"], ["updated_at", "Updated", "datetime"]]);

function discovery(path: string) {
  const isAssets = path === "/v1/assets/discovery";
  const isBars = path === "/v1/market-data/bar-configurations/discovery";
  const isSignals = path === "/v1/signal-jobs/discovery";
  const isDerivedUniverses = path === "/v1/derived-universes/discovery";
  const valuePath = isAssets ? "binance_symbol" : isBars || isSignals || isDerivedUniverses ? "name" : "uid";
  const header = isAssets ? "Binance Symbol" : isBars ? "Configuration" : isSignals ? "Signal" : isDerivedUniverses ? "Derived Universe" : "UID";
  const label = isAssets ? "Registered Binance assets" : isBars ? "Binance Bar Configurations" : isSignals ? "Binance Market-Cap Signals" : isDerivedUniverses ? "Derived Universes" : "Resources";
  const bulkActions = path === "/v1/universes/discovery" ? [
    { id: "run", label: "Populate assets", endpoint: "/v1/universes/run", method: "POST", tone: "primary", selection_modes: ["explicit"], options: [{ key: "execute", type: "boolean", default: true, label: "Execute population", description: "Register missing base-currency assets, replace the linked AssetCategory membership, and publish current market-cap observations. Turn this off for a read-only plan." }] },
    { id: "lock", label: "Lock", endpoint: "/v1/universes/lock", method: "POST", tone: "warning", selection_modes: ["explicit"], confirmation: { title: "Lock Universe", word: "LOCK", button_label: "Lock", warning: "Planning, population, and new market-cap signal calculations will be blocked. Existing data and memberships are retained." }, options: [] },
    { id: "unlock", label: "Unlock", endpoint: "/v1/universes/unlock", method: "POST", selection_modes: ["explicit"], options: [] },
    { id: "remove", label: "Remove", endpoint: "/v1/universes/remove", method: "POST", tone: "danger", selection_modes: ["explicit"], confirmation: { title: "Remove Universe", word: "REMOVE", button_label: "Remove", warning: "The Universe link and its owned Asset Category will be deleted." }, options: [] },
  ] : [];
  const columns = isSignals ? signalColumns : path === "/v1/portfolio-configurations/discovery" ? portfolioColumns : [{ id: isDerivedUniverses ? valuePath : valuePath.replaceAll("_", "-"), header, value_path: valuePath, data_type: "text", default_visible: true, hideable: false }];
  return { contract: "command-center.resource_discovery@v1", resource: { id: path.replaceAll("/", "-").replace(/^-+/, ""), label, item_label: isAssets ? "asset" : isBars ? "configuration" : isSignals ? "signal Job" : isDerivedUniverses ? "derived universe" : "resource", identity: { fields: ["uid"] } }, list: { controls: { search: { placeholder: "Search", fields: [valuePath] }, filters: [], ordering: [] }, columns }, bulk_actions: bulkActions };
}

async function fulfill(route: Route) {
  const url = new URL(route.request().url()); const path = url.pathname; const method = route.request().method();
  if (path === "/health") return route.fulfill({ json: { status: "ok" } });
  if (path === "/v1/project-state/configuration") return route.fulfill({ json: { api_version: "1.0.0", provider: "binance", ms_markets_version: "1.0.15", supported_account_families: ["spot", "usdm_futures"], supported_asset_classes: ["spot", "usdm-future"], request_user_uid: "user-1", registered_account_count: 1, registered_asset_count: 2 } });
  if (path.endsWith("/discovery")) return route.fulfill({ json: discovery(path) });
  if (path === "/v1/assets") return route.fulfill({ json: { items: [asset, quoteAsset], pageInfo: { ...pageInfo, totalItems: 2 } } });
  if (path === "/v1/assets/currencies") return route.fulfill({ json: { items: [quoteAsset], pageInfo } });
  if (path === `/v1/assets/${asset.uid}`) return route.fulfill({ json: asset });
  if (path === "/v1/accounts") return route.fulfill({ json: { items: [], pageInfo: { ...pageInfo, totalItems: 0 } } });
  if (path === "/v1/market-data/bar-configurations") return route.fulfill({ json: { items: [bars], pageInfo } });
  if (path === `/v1/market-data/bar-configurations/${bars.uid}`) return route.fulfill({ json: bars });
  if (path === `/v1/market-data/bar-configurations/${bars.uid}/actions/resolve`) return route.fulfill({ json: { configuration: bars, dataset_identifier: "binance-connectors.binance_1d_trade_bars", cadence: "1d", columns: ["time_index", "asset_identifier", "close"] } });
  if (path === "/v1/universes") return route.fulfill({ json: { items: [universe], pageInfo } });
  if (path === `/v1/universes/${universe.uid}`) return route.fulfill({ json: universe });
  if (path === `/v1/universes/${universe.uid}/assets`) return route.fulfill({ json: { items: [asset], pageInfo } });
  if (path === "/v1/universes/run" && method === "POST") return route.fulfill({ json: { results: [], executed: true } });
  if (path === "/v1/universes/lock" && method === "POST") return route.fulfill({ json: { results: [{ ...universe, is_locked: true }] } });
  if (path === "/v1/universes/unlock" && method === "POST") return route.fulfill({ json: { results: [{ ...universe, is_locked: false }] } });
  if (path === "/v1/universes/remove" && method === "POST") return route.fulfill({ json: { results: [{ removed: true, universe_uid: universe.uid }] } });
  if (path === "/v1/derived-universes") return route.fulfill({ status: method === "POST" ? 201 : 200, json: method === "POST" ? derivedUniverse : { items: [derivedUniverse], pageInfo } });
  if (path === `/v1/derived-universes/${derivedUniverse.uid}`) return route.fulfill({ json: derivedUniverse });
  if (path === `/v1/derived-universes/${derivedUniverse.uid}/assets`) return route.fulfill({ json: { items: [asset], pageInfo } });
  if (path === `/v1/derived-universes/${derivedUniverse.uid}/mappings`) return route.fulfill({ json: [derivedMapping] });
  if (path === `/v1/derived-universes/${derivedUniverse.uid}/materialize` && method === "POST") return route.fulfill({ json: { derived_universe_uid: derivedUniverse.uid, selected_count: 25, can_execute: true } });
  if (path === "/v1/signal-jobs") return route.fulfill({ json: { items: [signal], pageInfo } });
  if (path === `/v1/signal-jobs/${signal.uid}`) return route.fulfill({ json: signal });
  if (path === `/v1/signal-jobs/${signal.uid}/observations`) return route.fulfill({ json: { configuration_uid: signal.uid, signal_uid: signal.signal_uid, observation_count: 1, asset_count: 2, time_indexes: ["2026-09-09T00:00:00Z"], assets: [{ asset_identifier: "BTC", symbol: "BTC", weights: [0.65] }, { asset_identifier: "ETH", symbol: "ETH", weights: [0.35] }] } });
  if (path === `/v1/signal-jobs/${signal.uid}/runs`) return route.fulfill({ json: [] });
  if (path === `/v1/signal-jobs/${signal.uid}/actions/run` && method === "POST") return route.fulfill({ status: 202, json: { configuration_uid: signal.uid, job_uid: signal.job_uid, job_run_uid: "run-1", status: "QUEUED", status_url: "/v1/operations/job-runs/run-1", poll_after_ms: 1 } });
  if (path === "/v1/operations/job-runs/run-1") return route.fulfill({ json: { uid: "run-1", job_uid: signal.job_uid, job_name: "signal", configuration_uid: signal.uid, status: "SUCCEEDED", execution_start: "2026-09-09T12:00:00Z", execution_end: "2026-09-09T12:01:00Z", commit_hash: "0123456789", runtime_image_uid: null, runtime_image_digest: null, command_args: [], logs_url: null, error: null } });
  if (path === "/v1/portfolio-rebalance-configurations") return route.fulfill({ json: { items: [rebalance], pageInfo } });
  if (path === "/v1/portfolio-configurations/capabilities") return route.fulfill({ json: { portfolio_exposure_is_inferred: true, derived_universe_target_types: [{ value: "base_currency", label: "Base currency", availability: "available", requires_initial_nav: false, held_asset_type: "currency", funding_enabled: false }, { value: "usdm_perpetual", label: "USD-M perpetual", availability: "available", requires_initial_nav: true, held_asset_type: "future", funding_enabled: true, funding_dataset_identifier: "BinancePerpetualFundingRateTS", blocker: null }], user_supplied_time_index_meta_table_uids: false } });
  if (path === "/v1/portfolio-configurations") return route.fulfill({ json: { items: [portfolio], pageInfo } });
  if (path === `/v1/signal-jobs/${signal.uid}/actions/pause` && method === "POST") return route.fulfill({ json: { ...signal, scheduled: false, lifecycle_state: "paused" } });
  if (path === `/v1/portfolio-configurations/${portfolio.uid}` && method === "PATCH") return route.fulfill({ json: { ...portfolio, scheduled: false } });
  if (path === `/v1/portfolio-configurations/${portfolio.uid}`) return route.fulfill({ json: portfolio });
  if (path === `/v1/portfolio-configurations/${portfolio.uid}/runs`) return route.fulfill({ json: [failedPortfolioRun] });
  return route.fulfill({ status: method === "POST" ? 201 : 200, json: {} });
}

async function mockApi(page: Page) { await page.route("http://127.0.0.1:8321/**", fulfill); }

test("keeps resource views unmounted until the API and data models are ready", async ({ page }) => {
  let releaseConfiguration!: () => void;
  const configurationReady = new Promise<void>((resolve) => {
    releaseConfiguration = resolve;
  });

  await page.route("http://127.0.0.1:8321/**", async (route) => {
    if (new URL(route.request().url()).pathname === "/v1/project-state/configuration") {
      await configurationReady;
    }
    return fulfill(route);
  });
  await page.goto("/assets");

  const statusScreen = page.locator("[data-cc-application-status-screen]");
  await expect(statusScreen).toBeVisible();
  await expect(statusScreen).toContainText("Preparing Binance Connectors");
  await expect(page.getByText("Registered Binance assets", { exact: true })).toHaveCount(0);

  releaseConfiguration();

  await expect(page.getByText("Registered Binance assets", { exact: true })).toBeVisible();
  await expect(statusScreen).toHaveCount(0);
});

test("retries a transient startup failure without showing the resource error", async ({ page }) => {
  let attempts = 0;
  let releaseSuccessfulRetry!: () => void;
  const successfulRetryReady = new Promise<void>((resolve) => {
    releaseSuccessfulRetry = resolve;
  });

  await page.route("http://127.0.0.1:8321/**", async (route) => {
    if (new URL(route.request().url()).pathname === "/v1/project-state/configuration") {
      attempts += 1;
      if (attempts === 1) {
        return route.fulfill({
          status: 503,
          json: {
            detail: {
              code: "dependency_unavailable",
              message: "The operation could not be completed by a required service.",
              retryable: true,
            },
          },
        });
      }
      await successfulRetryReady;
    }
    return fulfill(route);
  });
  await page.goto("/assets");

  const statusScreen = page.locator("[data-cc-application-status-screen]");
  await expect(statusScreen).toContainText("Retrying automatically");
  await expect(statusScreen).not.toContainText(
    "The operation could not be completed by a required service.",
  );
  await expect(page.getByText("Registered Binance assets", { exact: true })).toHaveCount(0);
  await expect.poll(() => attempts).toBeGreaterThanOrEqual(2);

  releaseSuccessfulRetry();

  await expect(page.getByText("Registered Binance assets", { exact: true })).toBeVisible();
});

test("keeps retrying while the API is unavailable and recovers automatically", async ({ page }) => {
  let ready = false;
  let attempts = 0;

  await page.route("http://127.0.0.1:8321/**", async (route) => {
    if (new URL(route.request().url()).pathname === "/v1/project-state/configuration") {
      attempts += 1;
      if (!ready) {
        return route.fulfill({
          status: 503,
          json: { detail: { message: "Dependency unavailable.", retryable: true } },
        });
      }
    }
    return fulfill(route);
  });
  await page.goto("/assets");

  const statusScreen = page.locator("[data-cc-application-status-screen]");
  await expect(statusScreen).toContainText("Retrying automatically every 1 second");
  await expect.poll(() => attempts).toBeGreaterThanOrEqual(14);
  await expect(statusScreen).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry startup" })).toHaveCount(0);
  await expect(page.getByText("Registered Binance assets", { exact: true })).toHaveCount(0);

  ready = true;
  await expect(page.getByText("Registered Binance assets", { exact: true })).toBeVisible();
  await expect(statusScreen).toHaveCount(0);
});

test("lists registered Binance assets and opens the planned registration flow", async ({ page }) => {
  await mockApi(page); await page.goto("/assets");
  await expect(page.locator('link[rel~="icon"]')).toHaveAttribute("href", "/mainsequence-favicon.png");
  await expect(page.locator('img.cc-application-navigation-panel__application-icon[src="/binance-navigation-logo.svg"]')).toBeVisible();
  await expect(page.getByText("Registered Binance assets", { exact: true })).toBeVisible();
  await expect(page.getByText("BTCUSDT", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Register assets" }).click();
  await expect(page.getByRole("dialog", { name: "Register Binance assets" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Plan registration" })).toBeEnabled();
});

for (const pointer of ["fine", "coarse"] as const) {
  test.describe(`${pointer} pointer layout`, () => {
    test.use({ hasTouch: pointer === "coarse" });

    test("uses one Command Center navigation panel and the resource-list shell", async ({ page }) => {
      await mockApi(page);
      await page.goto("/assets");

      await expect(page.locator(".cc-application-navigation-shell")).toHaveCount(0);
      await expect(page.locator(".cc-application-rail")).toHaveCount(0);
      await expect(page.locator("[data-app-navigation-panel]")).toHaveCount(1);
      await expect(page.locator("[data-cc-application-page]")).toHaveCount(1);
      const resourceList = page.locator(".cc-resource-list-page");
      await expect(resourceList).not.toHaveClass(/cc-resource-list-page--embedded/);
      await expect(resourceList.getByRole("heading", { level: 1, name: "Registered Binance assets" })).toBeVisible();
      await expect(page.getByText("BTCUSDT", { exact: true })).toBeVisible();

      await assertCommandCenterPageLayout(page, { viewports: COMMAND_CENTER_LAYOUT_VIEWPORTS.filter(viewport => viewport.pointer === pointer) });

      const lightThemeVariables = buildThemeCssVariableMap({ theme: quartzLightTheme });
      await page.evaluate((variables) => {
        for (const [name, value] of Object.entries(variables)) {
          document.documentElement.style.setProperty(name, value);
        }
        document.documentElement.dataset.themeMode = "light";
      }, lightThemeVariables);
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background").trim())).toBe(lightThemeVariables["--background"]);
      await assertCommandCenterPageLayout(page, { viewports: COMMAND_CENTER_LAYOUT_VIEWPORTS.filter(viewport => viewport.pointer === pointer) });

      await page.setViewportSize({ width: 375, height: 812 });
      await expect(page.locator("[data-app-navigation-panel]")).toHaveCount(0);
      await page.getByRole("button", { name: "Open Binance Connectors navigation" }).click();
      await expect(page.locator("[data-app-navigation-panel]")).toBeVisible();
      await expect(page.locator(".cc-application-rail")).toHaveCount(0);
      await page.getByRole("button", { name: "Close Binance Connectors navigation" }).click();
      await expect(page.locator("[data-app-navigation-panel]")).toHaveCount(0);
    });
  });
}

// binance-connectors ADR 0021: credentials are typed once, stored encrypted by the connector, and
// never come back. The API returns the key's fingerprint and when the credentials were stored.
const account = { uid: "account-1", account_uid: "account-1", unique_identifier: "ab12cd34ef56ab78__BINANCE", account_name: "Treasury spot", account_family: "spot", is_paper: false, account_is_active: true, api_key_fingerprint: "ab12cd34ef56ab78", has_credentials: true, credentials_updated_at: "2026-10-24T10:00:00Z", credentials_updated_by_user_uid: "user-1", can_trade: true, snapshot_time: "2026-10-24T10:00:00Z" };

test("registers an account from typed credentials that never reappear", async ({ page }) => {
  const testKey = randomUUID();
  const testSecret = randomUUID();
  const bodies: Array<Record<string, unknown>> = [];
  const requestedPaths: string[] = [];
  page.on("request", (request) => requestedPaths.push(new URL(request.url()).pathname));
  await page.route("http://127.0.0.1:8321/**", async (route) => {
    const url = new URL(route.request().url()); const method = route.request().method();
    if (url.pathname === "/v1/accounts/registration/preflight" && method === "POST") { bodies.push(route.request().postDataJSON()); return route.fulfill({ json: { allowed: true, detail: "ok", blockers: [], warnings: [] } }); }
    if (url.pathname === "/v1/accounts" && method === "POST") { bodies.push(route.request().postDataJSON()); return route.fulfill({ status: 201, json: account }); }
    if (url.pathname === "/v1/accounts" && bodies.length) return route.fulfill({ json: { items: [account], pageInfo } });
    if (url.pathname === `/v1/accounts/${account.uid}`) return route.fulfill({ json: account });
    if (url.pathname === `/v1/accounts/${account.uid}/holdings/latest`) return route.fulfill({ json: { items: [], pageInfo: { ...pageInfo, totalItems: 0 } } });
    return fulfill(route);
  });
  await page.goto("/accounts");
  await page.getByRole("button", { name: "Register account" }).click();
  const dialog = page.getByRole("dialog", { name: "Register Binance account" });
  await expect(dialog.getByText(/Secret/)).toHaveCount(0);
  await dialog.getByLabel("Account name").fill("Treasury spot");
  const keyField = dialog.getByLabel("API key", { exact: true });
  const secretField = dialog.getByLabel("API secret", { exact: true });
  await expect(keyField).toHaveAttribute("type", "password");
  await expect(secretField).toHaveAttribute("type", "password");
  await expect(dialog.getByRole("button", { name: "Register account" })).toBeDisabled();
  await keyField.fill(testKey);
  await secretField.fill(testSecret);
  await dialog.getByRole("button", { name: "Register account" }).click();
  await expect(dialog).toBeHidden();

  const body = { account_name: "Treasury spot", account_family: "spot", environment: "live", api_key: testKey, api_secret: testSecret };
  expect(bodies).toEqual([body, body]);
  expect(requestedPaths.some((path) => path.includes("secret-references"))).toBe(false);

  // The generic discovery mock lists accounts by UID; the detail view shows the account itself.
  await page.getByRole("cell", { name: account.uid, exact: true }).click();
  await expect(page.getByText("Treasury spot", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("API key fingerprint", { exact: true })).toBeVisible();
  await expect(page.getByText("ab12cd34ef56ab78", { exact: true })).toBeVisible();
  await expect(page.getByText(/Stored encrypted/)).toBeVisible();
  await expect(page.getByText(/Secret/)).toHaveCount(0);
  const content = await page.content();
  expect(content).not.toContain(testKey);
  expect(content).not.toContain(testSecret);
});

test("creates one Universe without exposing a source workflow", async ({ page }) => {
  const requestedPaths: string[] = [];
  page.on("request", (request) => requestedPaths.push(new URL(request.url()).pathname));
  await mockApi(page);
  await page.goto("/universe-sources");

  await expect.poll(() => new URL(page.url()).pathname).toBe("/universes");
  await expect(page.getByText("Universe Sources", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Create universe" }).click();
  const dialog = page.getByRole("dialog", { name: "Create Asset Universe" });
  await expect(dialog.getByLabel("Universe source")).toHaveCount(0);
  await dialog.getByLabel("Excluded currency symbols").fill("doge, XRP doge");
  const requestPromise = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/v1/universes");
  await dialog.getByRole("button", { name: "Create Universe" }).click();
  const request = await requestPromise;

  expect(request.postDataJSON()).toEqual({
    name: "Top crypto by market cap",
    source_kind: "market_cap",
    provider: "coinlore",
    top_n: 25,
    denomination: "USD",
    exclude_stablecoins: true,
    excluded_currency_symbols: ["DOGE", "XRP"],
  });
  expect(requestedPaths.some((path) => path.startsWith("/v1/universe-sources"))).toBe(false);
});

test("maintains stablecoin membership from the canonical Universe detail", async ({ page }) => {
  await mockApi(page);
  await page.route("http://127.0.0.1:8321/v1/universes**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/universes") {
      return route.fulfill({ json: { items: [stablecoinUniverse], pageInfo } });
    }
    if (path === "/v1/universes/" + stablecoinUniverse.uid) {
      return route.fulfill({ json: stablecoinUniverse });
    }
    if (path === "/v1/universes/" + stablecoinUniverse.uid + "/assets") {
      return route.fulfill({ json: { items: [quoteAsset], pageInfo } });
    }
    return fulfill(route);
  });
  await page.goto("/universes");
  const stablecoinRow = page.getByRole("row").filter({ hasText: "Stablecoins" });
  await expect(stablecoinRow).toBeVisible();
  await stablecoinRow.getByText(stablecoinUniverse.uid, { exact: true }).click();

  await expect(page.getByRole("heading", { name: "Maintain stablecoin quote assets" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Plan refresh" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Refresh membership" })).toHaveCount(0);
  await page.getByLabel("Stablecoin symbols").fill("usdt, USDC usdt");
  const requestPromise = page.waitForRequest((request) => request.method() === "PATCH" && new URL(request.url()).pathname === "/v1/universes/" + stablecoinUniverse.uid);
  await page.getByRole("button", { name: "Save stablecoins" }).click();
  const request = await requestPromise;

  expect(request.postDataJSON()).toEqual({ currency_symbols: ["USDT", "USDC"] });
  await expect(page.getByText("Stablecoin quote assets updated.")).toBeVisible();
});

test("populates Universe assets from the discovered resource action", async ({ page }) => {
  await mockApi(page); await page.goto("/universes");
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  const action = page.getByRole("menuitem", { name: "Populate assets", exact: true });
  await expect(action).toBeVisible();
  await action.click();

  const dialog = page.getByRole("dialog", { name: "Populate assets" });
  await expect(dialog.getByRole("checkbox", { name: "Execute population" })).toBeChecked();
  const requestPromise = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/v1/universes/run");
  await dialog.getByRole("button", { name: "Populate assets", exact: true }).click();
  const request = await requestPromise;

  expect(request.postDataJSON()).toEqual({
    selection: { mode: "explicit", uids: [universe.uid] },
    options: { execute: true },
  });
});

test("creates a Futures Derived Universe from a source Universe", async ({ page }) => {
  await mockApi(page);
  await page.goto("/derived-universes");

  await expect(page.getByRole("heading", { name: "Derived Universes" })).toBeVisible();
  await page.getByRole("button", { name: "Create Derived Universe" }).click();
  const dialog = page.getByRole("dialog", { name: "Create Derived Universe" });

  await dialog.getByRole("button", { name: "Source Universe" }).click();
  await page.getByRole("option", { name: /Top 25 crypto currencies/ }).click();
  await dialog.getByRole("button", { name: "Futures quote asset" }).click();
  await page.getByRole("option", { name: /^USDT/ }).click();
  await expect(dialog.getByText("Target size", { exact: true })).toHaveCount(0);

  const requestPromise = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/v1/derived-universes");
  await dialog.getByRole("button", { name: "Create Derived Universe" }).click();
  const request = await requestPromise;

  expect(request.postDataJSON()).toEqual({
    name: "USDT USD-M perpetual Universe",
    source_universe_uid: universe.uid,
    target_type: "usdm_perpetual",
    valuation_quote_asset_uid: quoteAsset.uid,
  });
});

test("shows and plans a Derived Universe bridge", async ({ page }) => {
  await mockApi(page);
  await page.goto("/derived-universes");
  await page.getByText("Top 25 USD-M perpetuals", { exact: true }).click();

  await expect(page.getByText("Currency-to-target mappings", { exact: true })).toBeVisible();
  await expect(page.getByText("BTCUSDT", { exact: true })).toBeVisible();
  const requestPromise = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return request.method() === "POST"
      && url.pathname === `/v1/derived-universes/${derivedUniverse.uid}/materialize`
      && url.searchParams.get("execute") === "false";
  });
  await page.getByRole("button", { name: "Plan bridge" }).click();
  await requestPromise;
  await expect(page.getByText("Latest bridge result", { exact: true })).toBeVisible();
});

test("locks an unlocked Universe through the discovered action", async ({ page }) => {
  await mockApi(page); await page.goto("/universes");
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Populate assets", exact: true })).toBeEnabled();
  await expect(page.getByRole("menuitem", { name: "Unlock", exact: true })).toBeDisabled();
  await expect(page.getByRole("menuitem", { name: "Remove", exact: true })).toBeEnabled();
  const action = page.getByRole("menuitem", { name: "Lock", exact: true });
  await expect(action).toHaveCount(1);
  await expect(action).toBeEnabled();
  await action.click();

  const dialog = page.getByRole("dialog", { name: "Lock Universe" });
  await dialog.getByLabel("Confirmation word").fill("LOCK");
  const requestPromise = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/v1/universes/lock");
  await dialog.getByRole("button", { name: "Lock", exact: true }).click();
  const request = await requestPromise;

  expect(request.postDataJSON()).toEqual({
    selection: { mode: "explicit", uids: [universe.uid] },
    options: {},
  });
});

test("monitors market-cap weights and a signal JobRun", async ({ page }) => {
  await mockApi(page); await page.goto("/signals");
  await expect(page.getByRole("heading", { name: /Market-Cap Signals/i })).toBeVisible();
  await page.getByText("Daily market-cap signal", { exact: true }).click();
  await expect(page.getByText("Market-cap weights", { exact: true })).toBeVisible();
  await expect(page.getByText("65%")).toBeVisible();
  await page.getByRole("button", { name: "Run now" }).click();
  await expect(page.getByText(/Signal JobRun succeeded/)).toBeVisible();
});

test("creates a signal that only chooses whether the shared Job's schedule includes it", async ({ page }) => {
  await mockApi(page); await page.goto("/signals");
  await page.getByRole("button", { name: "New signal" }).click();
  const dialog = page.getByRole("dialog", { name: "Create market-cap signal" });
  await expect(dialog.getByText("Job schedule", { exact: true })).toHaveCount(0);
  await expect(dialog.getByText("CPU request", { exact: true })).toHaveCount(0);
  const scheduled = dialog.getByLabel("Include in the shared signal Job's daily scheduled run");
  await expect(scheduled).toBeChecked();
  await scheduled.uncheck();
  await dialog.getByRole("button", { name: "Unlocked Derived Universe" }).click();
  await page.getByRole("option", { name: /Top 25 USD-M perpetuals/ }).click();
  const requestPromise = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/v1/signal-jobs");
  await dialog.getByRole("button", { name: "Create signal" }).click();

  expect((await requestPromise).postDataJSON()).toEqual({
    name: "Daily market-cap signal",
    description: null,
    derived_universe_uid: derivedUniverse.uid,
    weighting_method: "market_cap",
    maximum_forward_fill_seconds: 172800,
    scheduled: false,
  });
});

test("shows the shared signal schedule and pauses the configuration", async ({ page }) => {
  await mockApi(page); await page.goto("/signals");
  await page.getByText("Daily market-cap signal", { exact: true }).click();
  await expect(page.getByText("30 0 * * * UTC", { exact: true })).toBeVisible();
  await expect(page.getByText("Included", { exact: true })).toBeVisible();
  const requestPromise = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === `/v1/signal-jobs/${signal.uid}/actions/pause`);
  await page.getByRole("button", { name: "Pause" }).click();
  await requestPromise;
  await expect(page.getByText("Signal pause completed.")).toBeVisible();
});

test("pauses a portfolio through its scheduled flag", async ({ page }) => {
  await mockApi(page); await page.goto("/portfolios");
  await page.getByText(portfolio.name, { exact: true }).click();
  await expect(page.getByText("0 2 * * * UTC", { exact: true })).toBeVisible();
  const requestPromise = page.waitForRequest((request) => request.method() === "PATCH" && new URL(request.url()).pathname === `/v1/portfolio-configurations/${portfolio.uid}`);
  await page.getByRole("button", { name: "Pause" }).click();

  expect((await requestPromise).postDataJSON()).toEqual({ scheduled: false });
  await expect(page.getByText("Portfolio left out of the scheduled run.")).toBeVisible();
});

test("manages bars as a domain resource without exposing table UIDs", async ({ page }) => {
  await mockApi(page); await page.goto("/bar-configurations");
  await expect(page.getByRole("heading", { name: "Binance bar configurations" })).toBeVisible();
  await expect(page.getByText("Daily Binance trade bars", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New bars configuration" }).click();
  const dialog = page.getByRole("dialog", { name: "Create Binance bars configuration" });
  await expect(dialog.getByText("Bar kind", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/TimeIndexMetaTable UID/i)).toHaveCount(0);
});

test("opens the portfolio constructor with linked resource pickers", async ({ page }) => {
  await mockApi(page); await page.goto("/portfolios");
  await page.getByRole("button", { name: "New portfolio" }).click();
  const dialog = page.getByRole("dialog", { name: "Create market-cap portfolio" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Binance bars configuration", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/TimeIndexMetaTable UID/i)).toHaveCount(0);
  await expect(dialog.getByText("Valuation quote asset", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Held assets", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Exposure type", { exact: true })).toHaveCount(0);
  await expect(dialog.getByText("Job schedule", { exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel("Include in the shared portfolio Job's daily scheduled run")).toBeChecked();
  await dialog.getByRole("button", { name: "Market-cap signal" }).click();
  await page.getByRole("option", { name: /Daily market-cap signal/ }).click();
  await expect(dialog.locator('input[value="Binance USD-M perpetual Futures"]')).toBeVisible();
  await expect(dialog.getByLabel("Initial NAV")).toBeVisible();
  await expect(dialog.locator(".cc-resource-picker__value").filter({ hasText: "USDT" })).toBeVisible();
});

test("shows why a configuration run failed and which Portfolio the Job maintains", async ({ page }) => {
  await mockApi(page); await page.goto("/portfolios");
  await page.getByText(portfolio.name, { exact: true }).click();
  await expect(page.getByText("Recent JobRuns", { exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "The failed JobRun did not complete.", exact: true })).toBeVisible();
  await expect(page.getByText("Created by the first run", { exact: true })).toBeVisible();
});

test("shows a signal whose shared Job the binance-connectors push has not created yet", async ({ page }) => {
  await mockApi(page);
  await page.route("http://127.0.0.1:8321/v1/signal-jobs**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/v1/signal-jobs") return route.fulfill({ json: { items: [provisioningSignal], pageInfo } });
    if (path === `/v1/signal-jobs/${signal.uid}`) return route.fulfill({ json: provisioningSignal });
    return fulfill(route);
  });
  await page.goto("/signals");
  await expect(page.getByText("Awaiting workflow push", { exact: true })).toBeVisible();
  await page.getByText("Daily market-cap signal", { exact: true }).click();
  await expect(page.getByText("Created by the binance-connectors push", { exact: true })).toHaveCount(2);
});

test("ships nested operator documentation in the same artifact", async ({ page }) => {
  await page.goto("/docs/surfaces/signals-and-portfolios/");
  await expect(page.getByRole("heading", { name: "Signals and portfolios" })).toBeVisible();
  await expect(page.getByText(/Funding is mandatory for USD-M perpetual portfolios/)).toBeVisible();
});
