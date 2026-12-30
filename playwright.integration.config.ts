import { defineConfig } from "@playwright/test";
import { join, resolve, delimiter } from "node:path";
import { existsSync } from "node:fs";

const backend = resolve(
  process.env.BINANCE_BACKEND_DIR ?? "../binance-connectors",
);
const python = join(backend, ".venv/bin/python");
if (!existsSync(python))
  throw new Error("Set BINANCE_BACKEND_DIR to an installed Binance backend.");

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/lifecycle.integration.ts",
  workers: 1,
  retries: 0,
  use: {
    viewport: { width: 1440, height: 960 },
    baseURL: "http://127.0.0.1:4673",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: [
    {
      command: "node tests/fixture-host.mjs",
      port: 4674,
      reuseExistingServer: false,
    },
    ...["spot", "usdm"].map((family, index) => ({
      command: `"${python}" -B tests/binance_fixture.py ${family}`,
      env: {
        PYTHONPATH: [join(backend, "src"), process.env.PYTHONPATH]
          .filter(Boolean)
          .join(delimiter),
      },
      port: 18621 + index,
      reuseExistingServer: false,
    })),
    {
      command:
        "vite build --outDir node_modules/.cache/binance-integration && " +
        "vite preview --outDir node_modules/.cache/binance-integration --host 127.0.0.1 --port 4673 --strictPort",
      env: {
        // The parent on port 4674 is the second approved host in a production build.
        VITE_COMMAND_CENTER_ORIGIN: "https://primary.example.invalid",
        VITE_COMMAND_CENTER_ORIGINS:
          "https://primary.example.invalid,http://127.0.0.1:4674",
        VITE_FASTAPI_RESOURCE_RELEASE_UID:
          "11111111-1111-4111-8111-111111111111",
        VITE_USDM_FASTAPI_RESOURCE_RELEASE_UID:
          "22222222-2222-4222-8222-222222222222",
      },
      url: "http://127.0.0.1:4673/accounts",
      reuseExistingServer: false,
    },
  ],
});
