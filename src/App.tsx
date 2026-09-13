import {
  ApplicationStatusScreen,
  type ApplicationStatusScreenState,
  type ProgressStageDefinition,
} from "@dev-mainsequence/command-center-sdk/feedback";
import {
  ApplicationNavigationPanel,
  type NavigationApplicationDefinition,
  type NavigationIntent,
} from "@dev-mainsequence/command-center-sdk/navigation";
import {
  ApplicationPage,
  ApplicationPageStack,
} from "@dev-mainsequence/command-center-sdk/layout";
import {
  BadgeDollarSign,
  BookOpen,
  Boxes,
  CalendarClock,
  CircleDollarSign,
  Database,
  Landmark,
  Menu,
  PackageSearch,
  RadioTower,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  API_ENDPOINTS,
  ApiResponseError,
  type Account,
  type ApiTransport,
  type Asset,
  type BarConfiguration,
  type PortfolioConfiguration,
  type ProjectConfiguration,
  type RebalanceConfiguration,
  type SignalConfiguration,
  type Universe,
  type UniverseSource,
} from "./api";
import { DetailView, type DetailKind } from "./details";
import { CreateDialog, type CreateKind } from "./forms";
import {
  AccountsList,
  AssetsList,
  BarsList,
  PortfoliosList,
  RebalancesList,
  SignalsList,
  UniversesList,
  UniverseSourcesList,
} from "./resources";
import { createApplicationTransport, type TransportSnapshot } from "./transport";

type RouteId = "assets" | "accounts" | "bars" | "sources" | "universes" | "signals" | "rebalances" | "portfolios";

const ROUTES: Record<RouteId, string> = {
  assets: "/assets",
  accounts: "/accounts",
  bars: "/bar-configurations",
  sources: "/universe-sources",
  universes: "/universes",
  signals: "/signals",
  rebalances: "/rebalance-configurations",
  portfolios: "/portfolios",
};

function BinanceIcon({ className }: { className?: string }) {
  return <img alt="" aria-hidden="true" className={className} src="/binance-navigation-logo.svg" />;
}

const NAVIGATION: NavigationApplicationDefinition = {
  id: "binance-connectors",
  label: "Binance Connectors",
  description: "Crypto market-cap universes and portfolios",
  icon: BinanceIcon,
  href: ROUTES.assets,
  defaultDestinationId: "assets",
  subApplications: [
    {
      id: "registry",
      label: "Registry",
      destinations: [
        { id: "assets", label: "Assets", href: ROUTES.assets, icon: PackageSearch, description: "Register Binance instruments" },
        { id: "accounts", label: "Accounts", href: ROUTES.accounts, icon: Landmark, description: "Manage credential-safe accounts" },
        { id: "bars", label: "Bars", href: ROUTES.bars, icon: Database, description: "Configure reusable Binance price data" },
      ],
    },
    {
      id: "universe-workflow",
      label: "Market-cap Universe",
      destinations: [
        { id: "sources", label: "Universe Sources", href: ROUTES.sources, icon: BadgeDollarSign, description: "Configure ranked market-cap inputs" },
        { id: "universes", label: "Universes", href: ROUTES.universes, icon: Boxes, description: "Materialize base-currency membership" },
        { id: "signals", label: "Market-cap Signals", href: ROUTES.signals, icon: RadioTower, description: "Publish normalized weights" },
      ],
    },
    {
      id: "portfolio-workflow",
      label: "Portfolios",
      destinations: [
        { id: "rebalances", label: "Rebalance Rules", href: ROUTES.rebalances, icon: CalendarClock, description: "Define crypto calendar events" },
        { id: "portfolios", label: "Portfolios", href: ROUTES.portfolios, icon: CircleDollarSign, description: "Build quote-market portfolios" },
      ],
    },
    {
      id: "reference",
      label: "Reference",
      destinations: [{ id: "documentation", label: "Documentation", href: "/docs/", icon: BookOpen, description: "Architecture and operator guide" }],
    },
  ],
};

const COMPACT_NAVIGATION_QUERY = "(max-width: 767px)";

function isCompactNavigationViewport(): boolean {
  return window.matchMedia(COMPACT_NAVIGATION_QUERY).matches;
}

function routeFromPath(pathname: string): RouteId {
  if (pathname.startsWith(ROUTES.accounts)) return "accounts";
  if (pathname.startsWith(ROUTES.bars)) return "bars";
  if (pathname.startsWith(ROUTES.sources)) return "sources";
  if (pathname.startsWith(ROUTES.universes)) return "universes";
  if (pathname.startsWith(ROUTES.signals)) return "signals";
  if (pathname.startsWith(ROUTES.rebalances)) return "rebalances";
  if (pathname.startsWith(ROUTES.portfolios)) return "portfolios";
  return "assets";
}

function createKindForRoute(route: RouteId): CreateKind {
  return route === "assets" ? "asset" : route === "accounts" ? "account" : route === "bars" ? "bars" : route === "sources" ? "source" : route === "universes" ? "universe" : route === "signals" ? "signal" : route === "rebalances" ? "rebalance" : "portfolio";
}

function detailKindForRoute(route: RouteId): DetailKind {
  return createKindForRoute(route);
}

function transportMessage(snapshot: TransportSnapshot): string {
  if (snapshot.error) return snapshot.error;
  const status = snapshot.fastApiState?.status;
  if (status === "authorizing") return "Requesting delegated access to the Binance API…";
  if (status === "runtime-starting") return "The Binance API runtime is starting…";
  if (status === "forbidden") return "This user cannot access the configured Binance API release.";
  return "Waiting for Command Center to initialize the embedded application…";
}

type ReadinessPhase = "idle" | "checking" | "retrying" | "ready" | "error";

interface ApplicationReadiness {
  phase: ReadinessPhase;
  attempt: number;
  message: string | null;
}

const STARTUP_RETRY_DELAY_MS = import.meta.env.MODE === "e2e" ? 100 : 30_000;
const STARTUP_TIMEOUT_MS = import.meta.env.MODE === "e2e" ? 1_200 : 10 * 60_000;
const INITIAL_READINESS: ApplicationReadiness = { phase: "idle", attempt: 0, message: null };

function durationLabel(durationMs: number): string {
  if (durationMs % 60_000 === 0) {
    const minutes = durationMs / 60_000;
    return minutes === 1 ? "1 minute" : String(minutes) + " minutes";
  }
  const seconds = Math.ceil(durationMs / 1_000);
  return seconds === 1 ? "1 second" : String(seconds) + " seconds";
}

function isRetryableStartupError(error: unknown): boolean {
  if (!(error instanceof ApiResponseError)) return true;
  return error.status === 408 || error.status === 425 || error.status === 429 || error.status >= 500;
}

function terminalStartupMessage(error: unknown): string {
  if (error instanceof ApiResponseError) {
    if (error.status === 401) return "The Binance API session could not be authenticated.";
    if (error.status === 403) return "You do not have access to the configured Binance API release.";
    if (error.status === 404) return "The configured Binance API release is unavailable.";
    return "The Binance API rejected its startup check with status " + String(error.status) + ".";
  }
  return "The Binance API could not be reached.";
}

function waitForRetry(delayMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Startup check cancelled.", "AbortError"));
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function requiresReadinessRestart(status: string | undefined): boolean {
  return status === "runtime-starting"
    || status === "expired"
    || status === "authentication-failed"
    || status === "forbidden"
    || status === "missing-route"
    || status === "transient"
    || status === "cancelled"
    || status === "unavailable"
    || status === "unsupported"
    || status === "invalid";
}

function useApplicationReadiness(
  transport: ApiTransport | null,
  transportPhase: TransportSnapshot["phase"],
  fastApiStatus: string | undefined,
) {
  const [readiness, setReadiness] = useState<ApplicationReadiness>(INITIAL_READINESS);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    if (!transport || transportPhase !== "ready") {
      setReadiness(INITIAL_READINESS);
      return;
    }

    const controller = new AbortController();
    const startedAt = Date.now();

    const checkReadiness = async () => {
      let attempt = 0;
      let retryMessage: string | null = null;

      while (!controller.signal.aborted) {
        attempt += 1;
        setReadiness({
          phase: attempt === 1 ? "checking" : "retrying",
          attempt,
          message: retryMessage,
        });

        try {
          await transport.request<ProjectConfiguration>(API_ENDPOINTS.configuration, {
            method: "GET",
            signal: controller.signal,
          });
          if (!controller.signal.aborted) {
            setReadiness({ phase: "ready", attempt, message: null });
          }
          return;
        } catch (error) {
          if (controller.signal.aborted) return;

          if (!isRetryableStartupError(error)) {
            setReadiness({
              phase: "error",
              attempt,
              message: terminalStartupMessage(error),
            });
            return;
          }

          const elapsedMs = Date.now() - startedAt;
          if (elapsedMs >= STARTUP_TIMEOUT_MS) {
            setReadiness({
              phase: "error",
              attempt,
              message: "The Binance API did not become ready within "
                + durationLabel(STARTUP_TIMEOUT_MS)
                + ".",
            });
            return;
          }

          retryMessage = "The Binance API or its data models are not ready yet.";
          setReadiness({ phase: "retrying", attempt, message: retryMessage });

          try {
            await waitForRetry(
              Math.min(STARTUP_RETRY_DELAY_MS, STARTUP_TIMEOUT_MS - elapsedMs),
              controller.signal,
            );
          } catch {
            return;
          }
        }
      }
    };

    void checkReadiness();
    return () => controller.abort();
  }, [retryToken, transport, transportPhase]);

  useEffect(() => {
    if (readiness.phase === "ready" && requiresReadinessRestart(fastApiStatus)) {
      setReadiness({ phase: "checking", attempt: 0, message: null });
      setRetryToken((value) => value + 1);
    }
  }, [fastApiStatus, readiness.phase]);

  const retry = useCallback(() => {
    setReadiness({ phase: "checking", attempt: 0, message: null });
    setRetryToken((value) => value + 1);
  }, []);

  return { ...readiness, retry };
}

function startupStages(
  snapshot: TransportSnapshot,
  readiness: ApplicationReadiness,
): ProgressStageDefinition[] {
  const transportReady = snapshot.phase === "ready";
  const apiStatus: ProgressStageDefinition["status"] = readiness.phase === "ready"
    ? "complete"
    : readiness.phase === "error"
      ? "error"
      : transportReady
        ? "active"
        : "pending";

  return [
    {
      id: "command-center-session",
      label: "Command Center session",
      description: transportReady
        ? "The embedded application session is connected."
        : transportMessage(snapshot),
      status: snapshot.phase === "error" ? "error" : transportReady ? "complete" : "active",
    },
    {
      id: "binance-api-readiness",
      label: "Binance API and data models",
      description: readiness.phase === "ready"
        ? "The API responded and the Binance data models are available."
        : readiness.message ?? "Checking the API and its data-model attachments.",
      status: apiStatus,
      statusLabel: readiness.phase === "retrying" ? "Retrying" : undefined,
    },
  ];
}

function startupFeedbackState(
  snapshot: TransportSnapshot,
  readiness: ApplicationReadiness,
): ApplicationStatusScreenState {
  if (snapshot.phase === "error" || readiness.phase === "error") return "error";
  if (readiness.phase === "retrying" || snapshot.fastApiState?.status === "runtime-starting") {
    return "retrying";
  }
  return "loading";
}

export default function App() {
  const [snapshot, setSnapshot] = useState<TransportSnapshot>({ phase: "initializing", context: null, fastApiState: null, error: null });
  const [transport, setTransport] = useState<ApiTransport | null>(null);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [route, setRoute] = useState<RouteId>(() => routeFromPath(window.location.pathname));
  const [compactNavigation, setCompactNavigation] = useState(isCompactNavigationViewport);
  const [navigationOpen, setNavigationOpen] = useState(() => !isCompactNavigationViewport());
  const [createKind, setCreateKind] = useState<CreateKind | null>(null);
  const [detail, setDetail] = useState<{ kind: DetailKind; uid: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    setSnapshot({ phase: "initializing", context: null, fastApiState: null, error: null });
    setTransport(null);
    const connection = createApplicationTransport(setSnapshot);
    setTransport(connection.transport);
    return connection.dispose;
  }, [connectionAttempt]);

  const readiness = useApplicationReadiness(
    transport,
    snapshot.phase,
    snapshot.fastApiState?.status,
  );

  useEffect(() => { const update = () => { setRoute(routeFromPath(window.location.pathname)); setDetail(null); }; window.addEventListener("popstate", update); return () => window.removeEventListener("popstate", update); }, []);
  useEffect(() => {
    const media = window.matchMedia(COMPACT_NAVIGATION_QUERY);
    const update = () => {
      setCompactNavigation(media.matches);
      setNavigationOpen(!media.matches);
    };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const retryStartup = useCallback(() => {
    if (snapshot.phase === "error") {
      setConnectionAttempt((value) => value + 1);
      return;
    }
    readiness.retry();
  }, [readiness.retry, snapshot.phase]);

  const navigate = useCallback((nextRoute: RouteId) => {
    const pathname = ROUTES[nextRoute];
    window.history.pushState({}, "", pathname);
    setRoute(nextRoute);
    setDetail(null);
    if (window.matchMedia(COMPACT_NAVIGATION_QUERY).matches) setNavigationOpen(false);
  }, []);
  const onNavigate = useCallback((intent: NavigationIntent) => { if (intent.destinationId === "documentation") { window.location.assign("/docs/"); return; } navigate(intent.destinationId as RouteId); }, [navigate]);
  const changed = useCallback(() => { setRefreshKey((value) => value + 1); }, []);
  const created = useCallback(() => { setCreateKind(null); changed(); }, [changed]);
  const openDetail = useCallback((item: { uid: string }) => setDetail({ kind: detailKindForRoute(route), uid: item.uid }), [route]);

  const content = useMemo(() => {
    if (!transport) return null;
    const common = { transport, refreshKey, onCreate: () => setCreateKind(createKindForRoute(route)) };
    if (route === "assets") return <AssetsList {...common} onOpen={(item: Asset) => openDetail(item)} />;
    if (route === "accounts") return <AccountsList {...common} onOpen={(item: Account) => openDetail(item)} />;
    if (route === "bars") return <BarsList {...common} onOpen={(item: BarConfiguration) => openDetail(item)} />;
    if (route === "sources") return <UniverseSourcesList {...common} onOpen={(item: UniverseSource) => openDetail(item)} />;
    if (route === "universes") return <UniversesList {...common} onOpen={(item: Universe) => openDetail(item)} />;
    if (route === "signals") return <SignalsList {...common} onOpen={(item: SignalConfiguration) => openDetail(item)} />;
    if (route === "rebalances") return <RebalancesList {...common} onOpen={(item: RebalanceConfiguration) => openDetail(item)} />;
    return <PortfoliosList {...common} onOpen={(item: PortfolioConfiguration) => openDetail(item)} />;
  }, [openDetail, refreshKey, route, transport]);

  if (snapshot.phase !== "ready" || !transport || readiness.phase !== "ready") {
    const failed = snapshot.phase === "error" || readiness.phase === "error";
    const message = snapshot.phase !== "ready"
      ? transportMessage(snapshot)
      : readiness.phase === "error"
        ? readiness.message
        : "The application will open when the API and Binance data models are ready.";
    const notice = readiness.phase === "retrying"
      ? (readiness.message ?? "The backend is still starting.")
        + " Retrying automatically in "
        + durationLabel(STARTUP_RETRY_DELAY_MS)
        + "."
      : undefined;

    return (
      <ApplicationStatusScreen
        action={failed ? { label: "Retry startup", onSelect: retryStartup } : undefined}
        eyebrow={failed ? "Binance Connectors unavailable" : "Binance Connectors startup"}
        message={message}
        notice={notice}
        stages={startupStages(snapshot, readiness)}
        state={startupFeedbackState(snapshot, readiness)}
        title={failed ? "Application could not start" : "Preparing Binance Connectors"}
        variant="viewport"
      />
    );
  }

  return <div className="app-shell">
    {navigationOpen ? <ApplicationNavigationPanel
      activeDestinationId={route}
      application={NAVIGATION}
      className="app-navigation"
      onClose={compactNavigation ? () => setNavigationOpen(false) : undefined}
      onNavigate={onNavigate}
      panelWidth="17rem"
      showDestinationDescriptions
    /> : null}
    <main className="app-main">
      {compactNavigation && !navigationOpen ? <button
        aria-label="Open Binance Connectors navigation"
        className="icon-button mobile-navigation-trigger"
        onClick={() => setNavigationOpen(true)}
        type="button"
      ><Menu aria-hidden="true" size={18} /></button> : null}
      <ApplicationPage maxWidth="full">
        <ApplicationPageStack>
          {detail ? <DetailView {...detail} transport={transport} onBack={() => setDetail(null)} onChanged={changed} /> : content}
        </ApplicationPageStack>
      </ApplicationPage>
      {createKind ? <CreateDialog kind={createKind} transport={transport} onClose={() => setCreateKind(null)} onCreated={created} /> : null}
    </main>
  </div>;
}
