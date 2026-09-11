import { ApplicationStatusScreen } from "@dev-mainsequence/command-center-sdk/feedback";
import {
  ApplicationNavigationPanel,
  type NavigationApplicationDefinition,
  type NavigationIntent,
} from "@dev-mainsequence/command-center-sdk/navigation";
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
  type Account,
  type ApiTransport,
  type Asset,
  type BarConfiguration,
  type PortfolioConfiguration,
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
  return <span className={`binance-logo ${className ?? ""}`.trim()} aria-hidden="true"><span /></span>;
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

export default function App() {
  const [snapshot, setSnapshot] = useState<TransportSnapshot>({ phase: "initializing", context: null, fastApiState: null, error: null });
  const [transport, setTransport] = useState<ApiTransport | null>(null);
  const [route, setRoute] = useState<RouteId>(() => routeFromPath(window.location.pathname));
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [createKind, setCreateKind] = useState<CreateKind | null>(null);
  const [detail, setDetail] = useState<{ kind: DetailKind; uid: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const connection = createApplicationTransport(setSnapshot);
    setTransport(connection.transport);
    return connection.dispose;
  }, []);

  useEffect(() => { const update = () => { setRoute(routeFromPath(window.location.pathname)); setDetail(null); }; window.addEventListener("popstate", update); return () => window.removeEventListener("popstate", update); }, []);

  const navigate = useCallback((nextRoute: RouteId) => { const pathname = ROUTES[nextRoute]; window.history.pushState({}, "", pathname); setRoute(nextRoute); setDetail(null); setNavigationOpen(false); }, []);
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

  if (snapshot.phase !== "ready" || !transport) {
    return <ApplicationStatusScreen state={snapshot.phase === "error" ? "error" : "loading"} eyebrow="Binance Connectors" title={snapshot.phase === "error" ? "Connection unavailable" : "Connecting to Command Center"} message={transportMessage(snapshot)} />;
  }

  return <div className="app-shell">
    <button className="mobile-menu" type="button" onClick={() => setNavigationOpen(true)} aria-label="Open navigation"><Menu size={19} /></button>
    <aside className={`app-sidebar ${navigationOpen ? "app-sidebar--open" : ""}`}><ApplicationNavigationPanel application={NAVIGATION} activeDestinationId={route} onNavigate={onNavigate} onClose={() => setNavigationOpen(false)} showDestinationDescriptions /></aside>
    {navigationOpen ? <button className="nav-scrim" type="button" aria-label="Close navigation" onClick={() => setNavigationOpen(false)} /> : null}
    <main className="app-main">{detail ? <DetailView {...detail} transport={transport} onBack={() => setDetail(null)} onChanged={changed} /> : content}</main>
    {createKind ? <CreateDialog kind={createKind} transport={transport} onClose={() => setCreateKind(null)} onCreated={created} /> : null}
  </div>;
}
