import { expect, test, type Page, type Route } from "@playwright/test";
import { assertCommandCenterPageLayout } from "@dev-mainsequence/command-center-sdk/layout/testing";
import { buildThemeCssVariableMap, quartzLightTheme } from "@dev-mainsequence/command-center-sdk/theme";

const pageInfo = { pageIndex: 0, pageSize: 25, totalItems: 1, hasNextPage: false, hasPreviousPage: false };
const asset = { uid: "asset-btcusdt", unique_identifier: "binance_spot_BTCUSDT", binance_symbol: "BTCUSDT", display_symbol: "BTC/USDT", asset_family: "spot", asset_kind: "pair", asset_type: "binance-spot", status: "TRADING", last_seen_at: "2026-09-09T12:00:00Z" };
const bars = { uid: "bars-config-1", name: "Daily Binance trade bars", description: "Canonical portfolio prices", enabled: true, bar_kind: "trade_time", frequency_id: "1d", created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const universeSource = { uid: "source-top-25", name: "Top crypto by market cap", source_kind: "market_cap", provider: "coinlore", top_n: 25, denomination: "USD", exclude_stablecoins: true, excluded_currency_symbols: ["DOGE", "XRP"], enabled: true, created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const universe = { uid: "universe-top-25", source_uid: universeSource.uid, asset_category_uid: "category-top-25", display_name: "Top 25 crypto currencies", name: "top-25-crypto", source_kind: "market_cap", provider: "coinlore", top_n: 25, denomination: "USD", exclude_stablecoins: true, excluded_currency_symbols: ["DOGE", "XRP"], is_locked: false, asset_count: 23, asset_category: { uid: "category-top-25", unique_identifier: "crypto_top_25", display_name: "Top 25 crypto" }, created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const signal = { uid: "signal-config-1", name: "Daily market-cap signal", description: "Top 25 weights", universe_uid: universe.uid, weighting_method: "market_cap", maximum_forward_fill_seconds: 172800, job_uid: "job-signal-1", signal_uid: "signal-1", job: { uid: "job-signal-1" }, lifecycle_state: "ready", latest_run_status: "SUCCEEDED", latest_run_at: "2026-09-09T12:00:00Z", created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const rebalance = { uid: "rebalance-1", name: "Daily crypto close", description: null, strategy: "calendar_event_signal", calendar_identifier: "CRYPTO_24_7", session_label: "regular", rebalance_event: "market_close", event_offset_seconds: 0, rebalance_cadence: "every_session", rebalance_weekday: 0, created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };
const portfolio = { uid: "portfolio-1", name: "USDT market-cap portfolio", description: null, signal_configuration_uid: signal.uid, signal_uid: signal.signal_uid, source_signal_uid: signal.signal_uid, portfolio_signal_uid: signal.signal_uid, bars_configuration_uid: bars.uid, rebalance_configuration_uid: rebalance.uid, valuation_quote_asset_uid: "asset-usdt", exposure_type: "spot_currency", initial_nav: null, funding_dataset_identifier: null, upsample_frequency_id: "1d", intraday_bar_interpolation_rule: "ffill", valuation_column: "close", valuation_maximum_staleness_seconds: 86400, fail_on_missing_prices: true, commission_fee: 0.00018, rebalance_strategy: "calendar_event_signal", job_uid: "job-portfolio-1", job: { uid: "job-portfolio-1" }, latest_run_status: null, latest_run_at: null, created_at: "2026-09-09T10:00:00Z", updated_at: "2026-09-09T12:00:00Z" };

function discovery(path: string) {
  const isAssets = path === "/v1/assets/discovery";
  const isBars = path === "/v1/market-data/bar-configurations/discovery";
  const isSignals = path === "/v1/signal-jobs/discovery";
  const valuePath = isAssets ? "binance_symbol" : isBars || isSignals ? "name" : "uid";
  const header = isAssets ? "Binance Symbol" : isBars ? "Configuration" : isSignals ? "Signal" : "UID";
  const label = isAssets ? "Registered Binance assets" : isBars ? "Binance Bar Configurations" : isSignals ? "Binance Market-Cap Signals" : "Resources";
  const bulkActions = path === "/v1/universes/discovery" ? [
    { id: "run", label: "Populate assets", endpoint: "/v1/universes/run", method: "POST", tone: "primary", selection_modes: ["explicit"], options: [{ key: "execute", type: "boolean", default: true, label: "Execute population", description: "Register missing base-currency assets, replace the linked AssetCategory membership, and publish current market-cap observations. Turn this off for a read-only plan." }] },
    { id: "lock", label: "Lock", endpoint: "/v1/universes/lock", method: "POST", tone: "warning", selection_modes: ["explicit"], confirmation: { title: "Lock Universe", word: "LOCK", button_label: "Lock", warning: "Planning, population, and new market-cap signal calculations will be blocked. Existing data and memberships are retained." }, options: [] },
    { id: "unlock", label: "Unlock", endpoint: "/v1/universes/unlock", method: "POST", selection_modes: ["explicit"], options: [] },
    { id: "remove", label: "Remove", endpoint: "/v1/universes/remove", method: "POST", tone: "danger", selection_modes: ["explicit"], confirmation: { title: "Remove Universe", word: "REMOVE", button_label: "Remove", warning: "The Universe link and its owned Asset Category will be deleted." }, options: [] },
  ] : [];
  return { contract: "command-center.resource_discovery@v1", resource: { id: path.replaceAll("/", "-").replace(/^-+/, ""), label, item_label: isAssets ? "asset" : isBars ? "configuration" : isSignals ? "signal Job" : "resource", identity: { fields: ["uid"] } }, list: { controls: { search: { placeholder: "Search", fields: [valuePath] }, filters: [], ordering: [] }, columns: [{ id: valuePath.replaceAll("_", "-"), header, value_path: valuePath, data_type: "text", default_visible: true, hideable: false }] }, bulk_actions: bulkActions };
}

async function fulfill(route: Route) {
  const url = new URL(route.request().url()); const path = url.pathname; const method = route.request().method();
  if (path === "/health") return route.fulfill({ json: { status: "ok" } });
  if (path === "/v1/project-state/configuration") return route.fulfill({ json: { api_version: "1.0.0", provider: "binance", ms_markets_version: "1.0.15", supported_account_families: ["spot", "usdm_futures"], supported_asset_classes: ["spot", "usdm-future"], request_user_uid: "user-1", registered_account_count: 1, registered_asset_count: 2 } });
  if (path.endsWith("/discovery")) return route.fulfill({ json: discovery(path) });
  if (path === "/v1/assets") return route.fulfill({ json: { items: [asset], pageInfo } });
  if (path === `/v1/assets/${asset.uid}`) return route.fulfill({ json: asset });
  if (path === "/v1/accounts/secret-references") return route.fulfill({ json: { items: [{ name: "BINANCE_API_KEY" }, { name: "BINANCE_API_SECRET" }], pageInfo: { ...pageInfo, totalItems: 2 } } });
  if (path === "/v1/accounts") return route.fulfill({ json: { items: [], pageInfo: { ...pageInfo, totalItems: 0 } } });
  if (path === "/v1/market-data/bar-configurations") return route.fulfill({ json: { items: [bars], pageInfo } });
  if (path === `/v1/market-data/bar-configurations/${bars.uid}`) return route.fulfill({ json: bars });
  if (path === `/v1/market-data/bar-configurations/${bars.uid}/actions/resolve`) return route.fulfill({ json: { configuration: bars, dataset_identifier: "binance-connectors.binance_1d_trade_bars", cadence: "1d", columns: ["time_index", "asset_identifier", "close"] } });
  if (path === "/v1/universe-sources") return route.fulfill({ json: { items: [universeSource], pageInfo } });
  if (path === `/v1/universe-sources/${universeSource.uid}`) return route.fulfill({ json: universeSource });
  if (path === "/v1/universes") return route.fulfill({ json: { items: [universe], pageInfo } });
  if (path === `/v1/universes/${universe.uid}`) return route.fulfill({ json: universe });
  if (path === `/v1/universes/${universe.uid}/assets`) return route.fulfill({ json: { items: [asset], pageInfo } });
  if (path === "/v1/universes/run" && method === "POST") return route.fulfill({ json: { results: [], executed: true } });
  if (path === "/v1/universes/lock" && method === "POST") return route.fulfill({ json: { results: [{ ...universe, is_locked: true }] } });
  if (path === "/v1/universes/unlock" && method === "POST") return route.fulfill({ json: { results: [{ ...universe, is_locked: false }] } });
  if (path === "/v1/universes/remove" && method === "POST") return route.fulfill({ json: { results: [{ removed: true, universe_uid: universe.uid }] } });
  if (path === "/v1/signal-jobs") return route.fulfill({ json: { items: [signal], pageInfo } });
  if (path === `/v1/signal-jobs/${signal.uid}`) return route.fulfill({ json: signal });
  if (path === `/v1/signal-jobs/${signal.uid}/observations`) return route.fulfill({ json: { configuration_uid: signal.uid, signal_uid: signal.signal_uid, observation_count: 1, asset_count: 2, time_indexes: ["2026-09-09T00:00:00Z"], assets: [{ asset_identifier: "BTC", symbol: "BTC", weights: [0.65] }, { asset_identifier: "ETH", symbol: "ETH", weights: [0.35] }] } });
  if (path === `/v1/signal-jobs/${signal.uid}/runs`) return route.fulfill({ json: [] });
  if (path === `/v1/signal-jobs/${signal.uid}/actions/run` && method === "POST") return route.fulfill({ status: 202, json: { configuration_uid: signal.uid, job_uid: signal.job_uid, job_run_uid: "run-1", status: "QUEUED", status_url: "/v1/operations/job-runs/run-1", poll_after_ms: 1 } });
  if (path === "/v1/operations/job-runs/run-1") return route.fulfill({ json: { uid: "run-1", job_uid: signal.job_uid, job_name: "signal", configuration_uid: signal.uid, status: "SUCCEEDED", execution_start: "2026-09-09T12:00:00Z", execution_end: "2026-09-09T12:01:00Z", commit_hash: "0123456789", runtime_image_uid: null, runtime_image_digest: null, command_args: [], logs_url: null, error: null } });
  if (path === "/v1/portfolio-rebalance-configurations") return route.fulfill({ json: { items: [rebalance], pageInfo } });
  if (path === "/v1/portfolio-configurations/capabilities") return route.fulfill({ json: { exposure_types: [{ value: "spot_currency", label: "Spot currency", availability: "available", requires_initial_nav: false, held_asset_type: "currency", funding_enabled: false }, { value: "usdm_perpetual", label: "USD-M perpetual", availability: "blocked", requires_initial_nav: true, held_asset_type: "future", funding_enabled: true, funding_dataset_identifier: "BinancePerpetualFundingRateTS", blocker: "Signed-quantity execution simulation is not released." }], user_supplied_time_index_meta_table_uids: false } });
  if (path === "/v1/portfolio-configurations") return route.fulfill({ json: { items: [portfolio], pageInfo } });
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

test("stops bounded startup retries and recovers through the manual action", async ({ page }) => {
  let ready = false;

  await page.route("http://127.0.0.1:8321/**", async (route) => {
    if (
      new URL(route.request().url()).pathname === "/v1/project-state/configuration"
      && !ready
    ) {
      return route.fulfill({
        status: 503,
        json: { detail: { message: "Dependency unavailable.", retryable: true } },
      });
    }
    return fulfill(route);
  });
  await page.goto("/assets");

  const retryButton = page.getByRole("button", { name: "Retry startup" });
  await expect(retryButton).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText("Registered Binance assets", { exact: true })).toHaveCount(0);

  ready = true;
  await retryButton.click();

  await expect(page.getByText("Registered Binance assets", { exact: true })).toBeVisible();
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

  await assertCommandCenterPageLayout(page);

  const lightThemeVariables = buildThemeCssVariableMap({ theme: quartzLightTheme });
  await page.evaluate((variables) => {
    for (const [name, value] of Object.entries(variables)) {
      document.documentElement.style.setProperty(name, value);
    }
    document.documentElement.dataset.themeMode = "light";
  }, lightThemeVariables);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background").trim())).toBe(lightThemeVariables["--background"]);
  await assertCommandCenterPageLayout(page);

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator("[data-app-navigation-panel]")).toHaveCount(0);
  await page.getByRole("button", { name: "Open Binance Connectors navigation" }).click();
  await expect(page.locator("[data-app-navigation-panel]")).toBeVisible();
  await expect(page.locator(".cc-application-rail")).toHaveCount(0);
  await page.getByRole("button", { name: "Close Binance Connectors navigation" }).click();
  await expect(page.locator("[data-app-navigation-panel]")).toHaveCount(0);
});

test("configures explicit currency exclusions on a market-cap source", async ({ page }) => {
  await mockApi(page); await page.goto("/universe-sources");
  await page.getByRole("button", { name: "New source" }).click();
  const dialog = page.getByRole("dialog", { name: "Create market-cap source" });
  await dialog.getByLabel("Excluded currency symbols").fill("doge, XRP doge");
  const requestPromise = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/v1/universe-sources");
  await dialog.getByRole("button", { name: "Create source" }).click();
  const request = await requestPromise;
  expect(request.postDataJSON().excluded_currency_symbols).toEqual(["DOGE", "XRP"]);
});

test("populates Universe assets from the discovered resource action", async ({ page }) => {
  await mockApi(page); await page.goto("/universes");
  const action = page.getByRole("button", { name: "Populate assets", exact: true });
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

test("locks an unlocked Universe through the discovered action", async ({ page }) => {
  await mockApi(page); await page.goto("/universes");
  await expect(page.getByRole("button", { name: "Populate assets", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Unlock", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Remove", exact: true })).toHaveCount(1);
  const action = page.getByRole("button", { name: "Lock", exact: true });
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
  await expect(dialog.getByText("Exposure type", { exact: true })).toBeVisible();
  await dialog.getByLabel("Exposure type").selectOption("usdm_perpetual");
  await expect(dialog.getByLabel("Initial NAV")).toBeVisible();
  await expect(dialog.getByText(/Signed-quantity execution simulation is not released/)).toBeVisible();
});

test("ships nested operator documentation in the same artifact", async ({ page }) => {
  await page.goto("/docs/surfaces/signals-and-portfolios/");
  await expect(page.getByRole("heading", { name: "Signals and portfolios" })).toBeVisible();
  await expect(page.getByText(/Funding is mandatory for USD-M perpetual portfolios/)).toBeVisible();
});
