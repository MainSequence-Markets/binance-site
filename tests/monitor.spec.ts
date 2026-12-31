import {readFileSync} from "node:fs";
const discovery=JSON.parse(readFileSync(new URL("./discovery.json",import.meta.url),"utf8"));
import { expect, test, type Page } from "@playwright/test";

const capabilities = ["accounts", "holdings"].map(key => ({
  key, name: key, purpose: key, contents: [key], surfaces: ["api"], availability: "available",
  actions: key === "accounts" ? ["list", "plan registration", "register", "update", "sync holdings", "remove"] : ["list"],
}));
const pageInfo = {pageIndex:0,pageSize:25,totalItems:0,hasNextPage:false,hasPreviousPage:false};
async function monitor(page: Page) {
  const calls:string[]=[];
  await page.route("**/v1/**", async route=>{
    const url=new URL(route.request().url());
    const path=url.pathname;
    calls.push(path);
    const family = url.port === "8322" ? "usdm" : "spot";
    const configuration = {account_family:family, paper_environment:"binance_demo", migrated_market_data_profiles:[`1d/${family}/raw`],organization_environment_uid:null,
        organization_environment_name:null,agent_uid:null,request_user_uid:"test-user"};
    const items = path==="/v1/assets" ? [{uid:"btc-id",unique_identifier:"BINANCE::00000000-0000-4000-8000-000000000001",
        ticker:"BTCUSDT",name:"Bitcoin",binance_asset_id:"00000000-0000-4000-8000-000000000001",
        asset_type:"currency",asset_class:"crypto",exchange:"BINANCE",tradable:true,fractionable:true}] : [];
    await route.fulfill({ json:path==="/v1/project-state/configuration" ? configuration :
        path==="/v1/project-state/capabilities" ? {
          capabilities,
          accounts: {
            list:true, detail:true, register:true, edit:true, activate:true,
            rotate:true, remove_keys:true, delete:true, latest:true, history:true,
            sync:true, bulk_capture:true, bulk_remove_keys:true,
            ...(family === "spot" ? {key_requests:true} : {}),
          },
        } :
        path==="/v1/accounts/key-requests" ? {items:[]} :
        path.endsWith("/discovery") ? discovery[path] :
        {items,pageInfo:{...pageInfo,totalItems:items.length}} });
  });
  return calls;
}

test("loads the account-owned workflow and shows registered pairs",async({page})=>{
  const calls=await monitor(page);
  await page.goto("/assets");
  await expect(page.getByRole("heading",{name:"Register Binance-backed assets"})).toBeVisible();
  await expect(page.locator(".binance-navigation-logo").first()).toBeVisible();
  await expect(page.getByText("BTCUSDT",{exact:true}).first()).toBeVisible();
  await expect(page.getByRole("link",{name:/^Universes/})).toHaveCount(0);
  expect(calls).toContain("/v1/project-state/configuration");
  expect(calls).toContain("/v1/assets");
});
for(const [route,resource] of [
  ["accounts","accounts"],["signals","signal-definitions"],["bars","market-data/bar-configurations"],
  ["rebalance-configurations","portfolio-rebalance-configurations"],["portfolios","portfolio-configurations"]]){
  test("opens "+route+" through its connector collection",async({page})=>{
    const errors:string[]=[];
    page.on("pageerror",err=>errors.push(err.message));
    const calls=await monitor(page);
    await page.goto("/"+route);
    await expect.poll(()=>calls).toContain("/v1/"+resource);
    await expect(page.getByRole("heading").first()).toBeVisible();
    expect(calls.some(path=>path.includes("universe")||path.includes("coinlore"))).toBeFalsy();
    expect(errors).toEqual([]);
  });
}
test("a failed bootstrap does not open a resource",async({page})=>{
  await page.route("**/v1/**",route=>route.fulfill({status:403,json:{detail:"Forbidden"}}));
  await page.goto("/assets");
  await expect(page.getByRole("heading",{name:"Application configuration unavailable"})).toBeVisible();
  await expect(page.getByText("Registration scope")).toHaveCount(0);
});

async function openRegistration(page: Page) {
  await page.getByRole("button", { name: "Register account", exact: true }).first().click();
  const form = page.locator("form.workflow-form");
  await expect(form.getByLabel("Environment")).toHaveValue("paper");
  await expect(form.getByRole("link", { name: "Binance Demo API Management" })).toHaveAttribute(
    "href", "https://demo.binance.com/en/my/settings/api-management",
  );
  for (const label of ["API key", "Secret key"]) {
    const field = form.getByLabel(label, { exact: true });
    await expect(field).toHaveAttribute("type", "password");
    await expect(field).toHaveValue("");
  }
  return form;
}

for (const family of ["spot","usdm"]) {
  test(family + " reviews and registers only with its matching Demo release", async ({ page }) => {
    await monitor(page);
    const requests: { port: string; path: string; body: unknown }[] = [];
    await page.route("**/v1/accounts**", async route => {
      const request = route.request();
      if (request.method() !== "POST") return route.fallback();
      const { port, pathname } = new URL(request.url());
      requests.push({ port, path: pathname, body: request.postDataJSON() });
      await route.fulfill({ json: pathname === "/v1/accounts" ? {
        uid: "demo-1", account_uid: "demo-1", unique_identifier: "demo",
        account_name: "Demo check", account_is_active: true, is_paper: true,
        credential_source: "managed", credentials_removed: false, credentials_stored: true,
      } : {
        account_unique_identifier: "demo", account_number: family + "-demo-1",
        status: "active", is_paper: true, credential_source: "managed",
        cash: "25", equity: "25", would_write_holdings: 1, unresolved_symbols: [],
        binance_asset_ids_to_register: [], cash_asset_identifiers_to_ensure: [],
      } });
    });
    await page.goto("/accounts");
    if (family === "usdm") await page.getByRole("combobox", { name: "Market", exact: true }).selectOption(family);
    const form = await openRegistration(page);
    await form.getByLabel("Account name").fill("Demo check");
    await form.getByLabel("API key", {exact:true}).fill("synthetic-public");
    await form.getByLabel("Secret key", {exact:true}).fill("synthetic-private");
    const submit = form.getByRole("button", { name: "Register account" });
    await expect(submit).toBeDisabled();
    await form.getByRole("button", { name: "Review registration" }).click();
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(form).toHaveCount(0);
    expect(requests).toEqual(["/v1/accounts/registration/preflight","/v1/accounts"].map(path => ({
      port: family === "usdm" ? "8322" : "8321", path,
      body: { environment: "paper", account_name: "Demo check",
        credentials: {source:"managed",api_key:"synthetic-public",secret_key:"synthetic-private"} },
    })));
    expect(page.url()).not.toContain("synthetic");
    await expect(page.locator("body")).not.toContainText("synthetic-private");
  });
}

test("changing environment or market discards both keys", async ({page}) => {
  await monitor(page);
  await page.goto("/accounts");
  const form = await openRegistration(page);
  for (const label of ["API key","Secret key"]) await form.getByLabel(label,{exact:true}).fill("temp");
  await form.getByRole("combobox", { name: "Environment" }).selectOption("live");
  for (const label of ["API key","Secret key"]) {
    await expect(form.getByLabel(label,{exact:true})).toHaveValue("");
    await form.getByLabel(label,{exact:true}).fill("temp");
  }
  await page.getByRole("combobox", { name: "Market", exact: true }).selectOption("usdm");
  await expect(form).toHaveCount(0);
  await openRegistration(page);
});

test("a misrouted Futures release cannot display a credential form", async ({ page }) => {
  await monitor(page);
  await page.route("**/v1/project-state/configuration", route => route.fulfill({json:{
    account_family: "spot", paper_environment: "binance_demo", migrated_market_data_profiles:["1d/spot/raw"],
  }}));
  await page.goto("/accounts");
  await page.getByRole("combobox", { name: "Market", exact: true }).selectOption("usdm");
  await expect(page.getByText(/^The API did not confirm the selected market/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Register account"})).toHaveCount(0);
});

test("a mismatched review, edited fields and a rejected key never authorize registration", async ({page}) => {
  await monitor(page);
  let attempts = 0;
  let creates = 0;
  await page.route("**/v1/accounts**", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    if (new URL(route.request().url()).pathname === "/v1/accounts") creates++;
    attempts++;
    if (attempts === 3) return route.fulfill({ status: 403, json: {
      detail: { code: "binance_credentials_rejected", message: "do-not-echo" },
    } });
    return route.fulfill({ json: {
      account_unique_identifier: "demo", is_paper: attempts !== 1,
      would_write_holdings: 0, unresolved_symbols: [],
    } });
  });
  await page.goto("/accounts");
  const form = await openRegistration(page);
  const review = form.getByRole("button", { name: "Review registration" });
  const register = form.getByRole("button", { name: "Register account" });
  await form.getByLabel("Account name").fill("Test");
  await form.getByLabel("API key", { exact: true }).fill("test-key");
  await form.getByLabel("Secret key", { exact: true }).fill("test-secret");
  await review.click();
  await expect(form).toContainText("does not match the selected environment");
  await expect(register).toBeDisabled();
  await review.click();
  await expect(register).toBeEnabled();
  await form.getByLabel("Account name").fill("Changed");
  await expect(register).toBeDisabled();
  await review.click();
  await expect(form).toContainText("rejected the credentials");
  await expect(page.locator("body")).not.toContainText("do-not-echo");
  await expect(register).toBeDisabled();
  expect(creates).toBe(0);
});

test("explicit read-only capabilities suppress management in either family", async ({page}) => {
  const calls = await monitor(page);
  await page.route("**/v1/project-state/capabilities", route => route.fulfill({
    json: {capabilities, accounts: {list:true, detail:true}},
  }));
  await page.goto("/accounts");
  for (const market of ["spot","usdm"]) {
    if (market === "usdm") await page.getByRole("combobox", {name:"Market",exact:true}).selectOption(market);
    await expect(page.getByRole("heading", { name: market === "spot" ? /Binance Spot account registrations/ : /Binance USD-M Futures account registrations/ })).toBeVisible();
    await expect(page.getByRole("button",{name:"Register account"})).toHaveCount(0);
  }
  expect(calls).not.toContain("/v1/accounts/key-requests");
});

test("legacy action labels alone do not enable account writes or request key entry", async ({page}) => {
  const calls = await monitor(page);
  await page.route("**/v1/project-state/capabilities", route => route.fulfill({json: {capabilities}}));
  await page.goto("/accounts");
  await expect(page.getByText("This connector does not expose an account list or registration.")).toBeVisible();
  await expect(page.getByRole("button", {name: "Register account"})).toHaveCount(0);
  expect(calls).not.toContain("/v1/accounts/key-requests");
});
