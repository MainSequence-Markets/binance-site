import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

import { localApiProxy } from "./vite.local-api-proxy.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [
      react(),
      // Development only: forwards the page's API requests to the local Binance API with the
      // developer's Main Sequence access token.
      localApiProxy({ target: env.VITE_API_BASE_URL?.trim() || "http://127.0.0.1:8321" }),
    ],
  };
});
