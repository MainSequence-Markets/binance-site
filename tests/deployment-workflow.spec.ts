import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// The static-site declaration: a 3.0.0 static_site that names the Binance Connectors API instead of
// pinning a release UID. It needs no page, so it runs in the same suite without a browser.
const workflow = readFileSync(
  new URL("../.mainsequence/workflows/binance-connectors-site.yaml", import.meta.url),
  "utf8",
).replace(/^\s*#.*$/gm, "");

test("keeps the site's key as a 3.0.0 static_site", () => {
  expect(workflow).toMatch(/^api_version: "3\.0\.0"$/m);
  expect(workflow).toMatch(/^- key: binance-connectors-site\n {2}kind: static_site$/m);
  expect(workflow).not.toMatch(/release_kind|kind: resource_release/);
});

test("names the Binance Connectors API instead of pinning its release UID", () => {
  expect(workflow).toMatch(
    / {6}VITE_FASTAPI_RESOURCE_RELEASE_UID:\n {8}resource_release:\n {10}repository: binance-connectors\n {10}key: binance\n/,
  );
  expect(workflow).toContain(
    "      VITE_USDM_FASTAPI_RESOURCE_RELEASE_UID:\n        resource_release:\n          repository: binance-connectors\n          key: binance-usdm\n",
  );
  const buildEnvironment = workflow.match(/build_environment:\n((?: {6}.*\n)+)/)?.[1] ?? "";
  expect(buildEnvironment).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  expect(workflow).not.toMatch(/localhost|127\.0\.0\.1|COMMAND_CENTER_ORIGIN/);
  expect(workflow).toMatch(/icon_mask_path: public\/binance-navigation-logo\.svg/);
});
