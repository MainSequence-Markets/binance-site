import {
  createStaticSiteIframeClient,
  type StaticSiteFastApiTransportState,
  type StaticSiteIframeClient,
  type StaticSiteIframeContext,
} from "@dev-mainsequence/command-center-sdk/embed";
import {
  applyThemePresetToRoot,
  mainSequenceSpaceTheme,
  resolveCommandCenterThemeById,
} from "@dev-mainsequence/command-center-sdk/theme";

import { readApiResponse, type ApiTransport } from "./api";

export const EMBED_CHANNEL = "mainsequence.binance-connectors" as const;
const resourceReleaseUid = import.meta.env.VITE_FASTAPI_RESOURCE_RELEASE_UID?.trim() ?? "";
const commandCenterOrigin = import.meta.env.VITE_COMMAND_CENTER_ORIGIN?.trim() ?? "";
// In Vite development the page calls its own dev server, whose local API proxy
// (vite.local-api-proxy.ts, LOCAL_API_PROXY_PATH) forwards each request to the local API with the
// developer's access token; the page never holds a token. E2E builds call the mocked API origin.
const directApiBaseUrl = import.meta.env.DEV
  ? "/__binance_api__"
  : import.meta.env.VITE_API_BASE_URL?.trim() || "http://127.0.0.1:8321";

export interface TransportSnapshot {
  phase: "initializing" | "ready" | "error";
  context: StaticSiteIframeContext | null;
  fastApiState: StaticSiteFastApiTransportState | null;
  error: string | null;
}

function applyTheme(context?: StaticSiteIframeContext) {
  const preset = context
    ? resolveCommandCenterThemeById(context.themeId) ?? mainSequenceSpaceTheme
    : mainSequenceSpaceTheme;
  applyThemePresetToRoot(document.documentElement, { theme: preset });
  document.documentElement.dataset.themeMode = context?.themeMode ?? "dark";
}

function relativePath(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error("API requests must use a root-relative path.");
  }
  return path;
}

export function createApplicationTransport(
  onSnapshot: (snapshot: TransportSnapshot) => void,
): { transport: ApiTransport; dispose: () => void } {
  const allowDirect = import.meta.env.DEV || import.meta.env.MODE === "e2e";
  let client: StaticSiteIframeClient | null = null;
  let snapshot: TransportSnapshot = {
    phase: "initializing",
    context: null,
    fastApiState: null,
    error: null,
  };
  const publish = (next: Partial<TransportSnapshot>) => {
    snapshot = { ...snapshot, ...next };
    onSnapshot(snapshot);
  };

  applyTheme();

  if (allowDirect) {
    publish({ phase: "ready" });
    return {
      transport: {
        async request<T>(path: string, init?: RequestInit) {
          const response = await fetch(`${directApiBaseUrl.replace(/\/$/, "")}${relativePath(path)}`, init);
          return readApiResponse<T>(response);
        },
      },
      dispose: () => undefined,
    };
  }

  if (!resourceReleaseUid || !commandCenterOrigin) {
    const error = "This deployment is missing its FastAPI release UID or Command Center origin.";
    publish({ phase: "error", error });
    return {
      transport: { request: async () => { throw new Error(error); } },
      dispose: () => undefined,
    };
  }

  client = createStaticSiteIframeClient({
    channel: EMBED_CHANNEL,
    hostOrigin: commandCenterOrigin,
    parentWindow: window.parent,
    onContext: (context) => {
      applyTheme(context);
      publish({ phase: "ready", context, error: null });
    },
    onFastApiStateChange: (fastApiState) => publish({ fastApiState }),
    onProtocolError: (message) => publish({ phase: "error", error: message }),
  });
  const handleMessage = (event: MessageEvent) => client?.handleMessage(event);
  window.addEventListener("message", handleMessage);
  client.announceReady();

  return {
    transport: {
      async request<T>(path: string, init?: RequestInit) {
        if (!client) throw new Error("The Command Center transport is unavailable.");
        const response = await client.fetchFastApi(
          { resourceReleaseUid, path: relativePath(path) },
          init,
        );
        return readApiResponse<T>(response);
      },
    },
    dispose: () => {
      window.removeEventListener("message", handleMessage);
      client?.dispose();
    },
  };
}
