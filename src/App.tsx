import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertsHistoryView } from './components/AlertsHistoryView';
import { AuthGate } from './components/AuthGate';
import { FilterToolbar } from './components/FilterToolbar';
import { MarketOverview } from './components/MarketOverview';
import { SettingsView } from './components/SettingsView';
import { StockDetailDrawer } from './components/StockDetailDrawer';
import { StockTable } from './components/StockTable';
import { ToastMessage, ToastStack } from './components/ToastStack';
import { ActiveTabView, TopBar } from './components/TopBar';
import { UsersView } from './components/UsersView';
import { WatchlistView } from './components/WatchlistView';
import { SessionUser, StoredUser } from './utils/auth';
import { DEMO_STOCKS } from './data/demoStocks';
import {
  fetchFmpBatchQuotes,
  fetchSingleStockFundamentals,
} from './services/fmpService';
import {
  AlertEvent,
  EnrichedStock,
  GrahamSettings,
  MarketRegion,
  MosFilterOption,
  RecommendationLevel,
  RefreshIntervalOption,
  SectorName,
  SortDirection,
  SortField,
  StockAsset,
  WatchlistItem,
} from './types/stock';
import { exportStocksToCsv, formatPct, formatPrice } from './utils/formatters';
import { enrichStocks } from './utils/graham';

const STORAGE_KEYS = {
  THEME: 'graham_theme_pref',
  SETTINGS: 'graham_settings',
  WATCHLIST: 'graham_watchlist',
  ALERTS: 'graham_alert_history',
  GROWTH_OVERRIDES: 'graham_growth_overrides',
  USERS: 'graham_users_v1',
};

const ENV_FMP_API_KEY =
  (import.meta.env.VITE_FMP_API_KEY as string | undefined)?.trim() || '';

const DEFAULT_SETTINGS: GrahamSettings = {
  aaaBondYieldPct: 4.8,
  maxGrowthCapPct: 15,
  fmpApiKey: ENV_FMP_API_KEY,
  refreshInterval: 'OFF',
  browserNotificationsEnabled: false,
};

const DEFAULT_WATCHLIST: WatchlistItem[] = [
  {
    ticker: 'PFE',
    conditionType: 'MIN_MOS',
    thresholdValue: 30,
    enabled: true,
    createdAt: new Date().toISOString(),
  },
  {
    ticker: 'TTE.PA',
    conditionType: 'MIN_MOS',
    thresholdValue: 40,
    enabled: true,
    createdAt: new Date().toISOString(),
  },
];

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.THEME) === 'dark';
    } catch {
      return false;
    }
  });

  const [activeView, setActiveView] = useState<ActiveTabView>('screener');
  const [activeMarket, setActiveMarket] = useState<MarketRegion>('US');

  const [users, setUsers] = useState<StoredUser[]>(() =>
    loadFromStorage<StoredUser[]>(STORAGE_KEYS.USERS, [])
  );
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);

  const [stocks, setStocks] = useState<StockAsset[]>(DEMO_STOCKS);
  const [settings, setSettings] = useState<GrahamSettings>(() => {
    const loaded = loadFromStorage<GrahamSettings>(
      STORAGE_KEYS.SETTINGS,
      DEFAULT_SETTINGS
    );
    return {
      ...DEFAULT_SETTINGS,
      ...loaded,
      fmpApiKey: loaded.fmpApiKey || ENV_FMP_API_KEY,
    };
  });
  const [growthOverrides, setGrowthOverrides] = useState<Record<string, number>>(
    () => loadFromStorage<Record<string, number>>(STORAGE_KEYS.GROWTH_OVERRIDES, {})
  );
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() =>
    loadFromStorage<WatchlistItem[]>(STORAGE_KEYS.WATCHLIST, DEFAULT_WATCHLIST)
  );
  const [alertHistory, setAlertHistory] = useState<AlertEvent[]>(() =>
    loadFromStorage<AlertEvent[]>(STORAGE_KEYS.ALERTS, [])
  );

  // Filtres & Tri
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSector, setSelectedSector] = useState<SectorName | 'ALL'>('ALL');
  const [selectedRecommendation, setSelectedRecommendation] = useState<
    RecommendationLevel | 'ALL'
  >('ALL');
  const [mosFilter, setMosFilter] = useState<MosFilterOption>('ALL');
  const [requireLowPE, setRequireLowPE] = useState(false);
  const [requireLowDebt, setRequireLowDebt] = useState(false);
  const [requireDividend, setRequireDividend] = useState(false);
  const [sortField, setSortField] = useState<SortField>('marginOfSafetyPct');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // État réseau / notifications / panneau détail
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefreshTime, setLastRefreshTime] = useState<string | undefined>(
    undefined
  );
  const [apiNotice, setApiNotice] = useState<{
    type: 'info' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Synchronisation du thème sur <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  // Persistance localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.WATCHLIST, JSON.stringify(watchlist));
    } catch {
      // Ignore
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ALERTS, JSON.stringify(alertHistory));
    } catch {
      // Ignore
    }
  }, [alertHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.GROWTH_OVERRIDES,
        JSON.stringify(growthOverrides)
      );
    } catch {
      // Ignore
    }
  }, [growthOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    } catch {
      // Ignore
    }
  }, [users]);

  const pushToast = useCallback(
    (
      title: string,
      description: string,
      tone: ToastMessage['tone'] = 'info',
      ticker?: string
    ) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) =>
        [{ id, title, description, tone, ticker }, ...prev].slice(0, 4)
      );
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6500);
    },
    []
  );

  // Calcul dynamique de la formule de Graham sur toutes les valeurs
  const enrichedAllStocks = useMemo(
    () =>
      enrichStocks(
        stocks,
        settings.aaaBondYieldPct,
        settings.maxGrowthCapPct,
        growthOverrides
      ),
    [stocks, settings.aaaBondYieldPct, settings.maxGrowthCapPct, growthOverrides]
  );

  const watchlistMap = useMemo(() => {
    const map: Record<string, WatchlistItem> = {};
    for (const item of watchlist) {
      map[item.ticker] = item;
    }
    return map;
  }, [watchlist]);

  // Évaluateur d'alertes Watchlist
  const evaluateWatchlistAlerts = useCallback(
    (nextRawStocks: StockAsset[]) => {
      const enriched = enrichStocks(
        nextRawStocks,
        settings.aaaBondYieldPct,
        settings.maxGrowthCapPct,
        growthOverrides
      );
      const stockMap = new Map(enriched.map((s) => [s.ticker, s]));
      const now = Date.now();
      const newEvents: AlertEvent[] = [];
      const triggeredTickers = new Set<string>();

      for (const rule of watchlist) {
        if (!rule.enabled) continue;
        const st = stockMap.get(rule.ticker);
        if (!st) continue;

        const mos = st.graham.marginOfSafetyPct;
        const matched =
          rule.conditionType === 'MIN_MOS'
            ? mos !== null && mos >= rule.thresholdValue
            : st.price <= rule.thresholdValue;

        if (!matched) continue;

        // Anti-doublon : ne pas re-notifier le même seuil dans les 60 dernières secondes
        if (rule.lastTriggeredAt) {
          const prevTs = new Date(rule.lastTriggeredAt).getTime();
          if (!Number.isNaN(prevTs) && now - prevTs < 60_000) {
            continue;
          }
        }

        const isoNow = new Date(now).toISOString();
        triggeredTickers.add(rule.ticker);

        const event: AlertEvent = {
          id: `${rule.ticker}_${now}_${Math.random().toString(36).slice(2, 6)}`,
          ticker: st.ticker,
          name: st.name,
          market: st.market,
          currency: st.currency,
          conditionType: rule.conditionType,
          thresholdValue: rule.thresholdValue,
          observedPrice: st.price,
          observedMosPct: mos,
          triggeredAt: isoNow,
          read: false,
        };
        newEvents.push(event);

        const msg =
          rule.conditionType === 'MIN_MOS'
            ? `Marge de sécurité ${formatPct(mos)} (seuil ≥ ${formatPct(rule.thresholdValue, false)})`
            : `Cours à ${formatPrice(st.price, st.currency)} (cible ≤ ${formatPrice(rule.thresholdValue, st.currency)})`;

        pushToast(
          `Alerte Graham : ${st.ticker} (${st.name})`,
          msg,
          'success',
          st.ticker
        );

        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(`Alerte Graham · ${st.ticker}`, {
              body: `${st.name} — ${msg}`,
            });
          } catch {
            // Ignore browser notification failure
          }
        }
      }

      if (newEvents.length > 0) {
        setAlertHistory((prev) => [...newEvents, ...prev].slice(0, 100));
        setWatchlist((prev) =>
          prev.map((w) =>
            triggeredTickers.has(w.ticker)
              ? { ...w, lastTriggeredAt: new Date(now).toISOString() }
              : w
          )
        );
      }
    },
    [
      watchlist,
      settings.aaaBondYieldPct,
      settings.maxGrowthCapPct,
      growthOverrides,
      pushToast,
    ]
  );

  // Simulation d'une variation de marché pour tester les alertes en Mode Démo
  const handleSimulateMarketTick = useCallback(() => {
    const nowIso = new Date().toISOString();
    const simulated = stocks.map((s) => {
      const deltaPct = (Math.random() - 0.52) * 0.05; // légère pression baissière possible (-2.6% à +2.4%)
      const nextPrice = Math.max(
        0.5,
        Number((s.price * (1 + deltaPct)).toFixed(s.currency === 'JPY' || s.currency === 'KRW' ? 0 : 2))
      );
      const nextPe = s.epsTTM > 0 ? Number((nextPrice / s.epsTTM).toFixed(2)) : s.peRatio;
      return {
        ...s,
        price: nextPrice,
        dayChangePct: Number((s.dayChangePct + deltaPct * 100).toFixed(2)),
        peRatio: nextPe,
        lastUpdated: nowIso,
      };
    });
    setStocks(simulated);
    setLastRefreshTime(nowIso);
    evaluateWatchlistAlerts(simulated);
    pushToast(
      'Variation simulée (Mode Démo)',
      'Les cours et marges de sécurité ont été recalculés sur les 60 valeurs.',
      'info'
    );
  }, [stocks, evaluateWatchlistAlerts, pushToast]);

  // Actualisation via FMP API (ou vérification Watchlist en Mode Démo)
  const handleRefreshPrices = useCallback(async () => {
    const cleanKey = settings.fmpApiKey.trim();

    if (!cleanKey) {
      // Mode Démo : évalue les alertes actives sur les cours courants et informe l'utilisateur
      const nowIso = new Date().toISOString();
      setLastRefreshTime(nowIso);
      evaluateWatchlistAlerts(stocks);
      setApiNotice({
        type: 'info',
        message:
          'Mode Démo actif : aucune clé API FMP renseignée. Saisissez une clé dans « Paramètres API » pour récupérer les cotations en direct, ou utilisez « Simuler variation » pour tester vos alertes.',
      });
      return;
    }

    setIsRefreshing(true);
    setApiNotice(null);

    try {
      const marketSlice = stocks.filter((s) => s.market === activeMarket);
      const result = await fetchFmpBatchQuotes(marketSlice, cleanKey);

      if (result.error) {
        setApiNotice({ type: 'error', message: result.error });
        pushToast('Erreur API FMP', result.error, 'warning');
        return;
      }

      const updatedMap = new Map(
        result.updatedStocks.map((s) => [s.ticker, s])
      );
      const mergedStocks = stocks.map((s) => updatedMap.get(s.ticker) ?? s);

      setStocks(mergedStocks);
      setLastRefreshTime(result.timestamp);

      if (result.warning) {
        setApiNotice({ type: 'warning', message: result.warning });
      } else {
        setApiNotice(null);
        pushToast(
          'Cours actualisés via FMP',
          `${result.updatedCount} valeurs mises à jour sur le marché sélectionné.`,
          'info'
        );
      }

      evaluateWatchlistAlerts(mergedStocks);
    } finally {
      setIsRefreshing(false);
    }
  }, [settings.fmpApiKey, stocks, activeMarket, evaluateWatchlistAlerts, pushToast]);

  // Boucle de rafraîchissement automatique configurable (1 min, 5 min, 15 min)
  const refreshRef = useRef(handleRefreshPrices);
  refreshRef.current = handleRefreshPrices;

  useEffect(() => {
    if (!currentUser || settings.refreshInterval === 'OFF') return;
    const minutes = parseInt(settings.refreshInterval, 10);
    if (Number.isNaN(minutes) || minutes <= 0) return;

    const intervalMs = minutes * 60_000;
    const timer = window.setInterval(() => {
      if (settings.fmpApiKey.trim()) {
        refreshRef.current();
      } else {
        // En mode démo sans clé API, on simule un tick pour démontrer la surveillance temps réel
        handleSimulateMarketTick();
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [
    currentUser,
    settings.refreshInterval,
    settings.fmpApiKey,
    handleSimulateMarketTick,
  ]);

  // Actualisation des ratios TTM pour une action unique depuis le panneau détail
  const handleRefreshSingleFundamentals = useCallback(
    async (ticker: string) => {
      const cleanKey = settings.fmpApiKey.trim();
      if (!cleanKey) return;
      const patch = await fetchSingleStockFundamentals(ticker, cleanKey);
      if (!patch) {
        pushToast(
          'Ratios TTM indisponibles',
          `Votre plan FMP n'a pas retourné les ratios TTM détaillés pour ${ticker}.`,
          'warning'
        );
        return;
      }
      setStocks((prev) =>
        prev.map((s) =>
          s.ticker === ticker
            ? { ...s, ...patch, lastUpdated: new Date().toISOString(), isLive: true }
            : s
        )
      );
      pushToast(
        'Fondamentaux actualisés',
        `BPA, PER et ratios TTM mis à jour pour ${ticker}.`,
        'info'
      );
    },
    [settings.fmpApiKey, pushToast]
  );

  // Filtrage & Tri du marché actif
  const marketStocks = useMemo(
    () => enrichedAllStocks.filter((s) => s.market === activeMarket),
    [enrichedAllStocks, activeMarket]
  );

  const filteredAndSortedStocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = marketStocks.filter((s) => {
      if (q) {
        const matchesQuery =
          s.ticker.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }

      if (selectedSector !== 'ALL' && s.sector !== selectedSector) {
        return false;
      }

      if (
        selectedRecommendation !== 'ALL' &&
        s.graham.recommendation !== selectedRecommendation
      ) {
        return false;
      }

      const mos = s.graham.marginOfSafetyPct;
      if (mosFilter === 'GT_0' && (mos === null || mos <= 0)) return false;
      if (mosFilter === 'GTE_20' && (mos === null || mos < 20)) return false;
      if (mosFilter === 'GTE_30' && (mos === null || mos < 30)) return false;
      if (mosFilter === 'GTE_50' && (mos === null || mos < 50)) return false;

      if (requireLowPE && !s.graham.passesPE) return false;
      if (requireLowDebt && !s.graham.passesDebt) return false;
      if (requireDividend && !s.graham.paysDividend) return false;

      return true;
    });

    const recommendationRank: Record<RecommendationLevel, number> = {
      STRONG_BUY: 5,
      BUY: 4,
      HOLD: 3,
      RISKY: 2,
      AVOID: 1,
    };

    return [...filtered].sort((a, b) => {
      const dir = sortDirection === 'asc' ? 1 : -1;

      const getVal = (item: EnrichedStock): string | number => {
        switch (sortField) {
          case 'ticker':
            return item.ticker;
          case 'name':
            return item.name;
          case 'sector':
            return item.sector;
          case 'price':
            return item.price;
          case 'epsTTM':
            return item.epsTTM;
          case 'gEffective':
            return item.graham.gEffective;
          case 'intrinsicValue':
            return item.graham.intrinsicValue ?? -Infinity;
          case 'marginOfSafetyPct':
            return item.graham.marginOfSafetyPct ?? -Infinity;
          case 'recommendation':
            return recommendationRank[item.graham.recommendation];
          case 'targetPrice20':
            return item.graham.targetPrice20 ?? -Infinity;
          case 'peRatio':
            return item.peRatio;
          case 'debtToEquity':
            return item.debtToEquity;
          case 'dividendYieldPct':
            return item.dividendYieldPct;
        }
      };

      const va = getVal(a);
      const vb = getVal(b);

      if (typeof va === 'string' && typeof vb === 'string') {
        return va.localeCompare(vb, 'fr') * dir;
      }
      return ((va as number) - (vb as number)) * dir;
    });
  }, [
    marketStocks,
    searchQuery,
    selectedSector,
    selectedRecommendation,
    mosFilter,
    requireLowPE,
    requireLowDebt,
    requireDividend,
    sortField,
    sortDirection,
  ]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'ticker' || field === 'name' || field === 'sector' ? 'asc' : 'desc');
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedSector('ALL');
    setSelectedRecommendation('ALL');
    setMosFilter('ALL');
    setRequireLowPE(false);
    setRequireLowDebt(false);
    setRequireDividend(false);
  };

  const handleUpsertWatchlist = (item: WatchlistItem) => {
    setWatchlist((prev) => {
      const exists = prev.some((w) => w.ticker === item.ticker);
      if (exists) {
        return prev.map((w) => (w.ticker === item.ticker ? item : w));
      }
      return [item, ...prev];
    });
    pushToast(
      'Watchlist mise à jour',
      `Surveillance active pour ${item.ticker}.`,
      'info'
    );
  };

  const handleRemoveWatchlist = (ticker: string) => {
    setWatchlist((prev) => prev.filter((w) => w.ticker !== ticker));
  };

  const handleQuickWatchlist = (stock: EnrichedStock) => {
    const existing = watchlistMap[stock.ticker];
    if (existing) {
      setSelectedTicker(stock.ticker);
      return;
    }
    handleUpsertWatchlist({
      ticker: stock.ticker,
      conditionType: 'MIN_MOS',
      thresholdValue: 20,
      enabled: true,
      createdAt: new Date().toISOString(),
    });
  };

  const handleChangeCustomGrowth = (ticker: string, growth: number | undefined) => {
    setGrowthOverrides((prev) => {
      const next = { ...prev };
      if (growth === undefined) {
        delete next[ticker];
      } else {
        next[ticker] = growth;
      }
      return next;
    });
  };

  const selectedStock = useMemo(
    () =>
      selectedTicker
        ? enrichedAllStocks.find((s) => s.ticker === selectedTicker) ?? null
        : null,
    [enrichedAllStocks, selectedTicker]
  );

  const unreadAlertsCount = useMemo(
    () => alertHistory.filter((a) => !a.read).length,
    [alertHistory]
  );

  const handleSelectView = (view: ActiveTabView) => {
    setActiveView(view);
    if (view === 'alerts' && unreadAlertsCount > 0) {
      // Marque les alertes comme lues à l'ouverture? Gardons un bouton explicite ou marquons après lecture : laissons le bouton "Tout marquer comme lu" visible pour que l'utilisateur voie quelles alertes sont nouvelles !
    }
  };

  if (!currentUser) {
    return (
      <AuthGate
        users={users}
        onCreateFirstAdmin={(admin) => setUsers([admin])}
        onAuthenticated={(sessionUser) => {
          setCurrentUser(sessionUser);
          setActiveView('screener');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100">
      <TopBar
        activeView={activeView}
        onSelectView={handleSelectView}
        onRefresh={handleRefreshPrices}
        isRefreshing={isRefreshing}
        unreadAlertsCount={unreadAlertsCount}
        watchlistCount={watchlist.length}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {activeView === 'screener' && (
          <>
            <MarketOverview
              activeMarket={activeMarket}
              onSelectMarket={setActiveMarket}
              marketStocks={marketStocks}
              hasApiKey={Boolean(settings.fmpApiKey.trim())}
              lastRefreshTime={lastRefreshTime}
              refreshInterval={settings.refreshInterval}
              onChangeRefreshInterval={(val: RefreshIntervalOption) =>
                setSettings((prev) => ({ ...prev, refreshInterval: val }))
              }
              onSimulateMarketTick={handleSimulateMarketTick}
              onExportCsv={() =>
                exportStocksToCsv(
                  filteredAndSortedStocks,
                  activeMarket,
                  settings.aaaBondYieldPct
                )
              }
              isDark={isDark}
              onToggleTheme={() => setIsDark((d) => !d)}
              onSelectStock={(st) => setSelectedTicker(st.ticker)}
              apiNotice={apiNotice}
            />

            <FilterToolbar
              aaaBondYieldPct={settings.aaaBondYieldPct}
              onChangeAaaBondYieldPct={(val) =>
                setSettings((prev) => ({ ...prev, aaaBondYieldPct: val }))
              }
              maxGrowthCapPct={settings.maxGrowthCapPct}
              onChangeMaxGrowthCapPct={(val) =>
                setSettings((prev) => ({ ...prev, maxGrowthCapPct: val }))
              }
              searchQuery={searchQuery}
              onChangeSearchQuery={setSearchQuery}
              selectedSector={selectedSector}
              onChangeSector={setSelectedSector}
              selectedRecommendation={selectedRecommendation}
              onChangeRecommendation={setSelectedRecommendation}
              mosFilter={mosFilter}
              onChangeMosFilter={setMosFilter}
              requireLowPE={requireLowPE}
              onToggleLowPE={() => setRequireLowPE((v) => !v)}
              requireLowDebt={requireLowDebt}
              onToggleLowDebt={() => setRequireLowDebt((v) => !v)}
              requireDividend={requireDividend}
              onToggleDividend={() => setRequireDividend((v) => !v)}
              totalCount={marketStocks.length}
              filteredCount={filteredAndSortedStocks.length}
              onResetFilters={handleResetFilters}
            />

            <StockTable
              stocks={filteredAndSortedStocks}
              sortField={sortField}
              sortDirection={sortDirection}
              onSort={handleSort}
              onSelectStock={(st) => setSelectedTicker(st.ticker)}
              watchlistMap={watchlistMap}
              onQuickWatchlist={handleQuickWatchlist}
              isRefreshing={isRefreshing}
              onResetFilters={handleResetFilters}
            />
          </>
        )}

        {activeView === 'watchlist' && (
          <WatchlistView
            allStocks={enrichedAllStocks}
            watchlist={watchlist}
            onUpsertWatchlist={handleUpsertWatchlist}
            onRemoveWatchlist={handleRemoveWatchlist}
            onSelectStock={(st) => setSelectedTicker(st.ticker)}
            onGoToScreener={() => setActiveView('screener')}
          />
        )}

        {activeView === 'alerts' && (
          <AlertsHistoryView
            alerts={alertHistory}
            allStocks={enrichedAllStocks}
            onSelectStock={(st) => setSelectedTicker(st.ticker)}
            onMarkAlertRead={(id) =>
              setAlertHistory((prev) =>
                prev.map((a) => (a.id === id ? { ...a, read: true } : a))
              )
            }
            onMarkAllRead={() =>
              setAlertHistory((prev) => prev.map((a) => ({ ...a, read: true })))
            }
            onClearHistory={() => setAlertHistory([])}
            onGoToWatchlist={() => setActiveView('watchlist')}
          />
        )}

        {activeView === 'users' && (
          <UsersView
            currentUser={currentUser}
            users={users}
            onAddUser={(u) => {
              if (currentUser.role !== 'admin') return;
              setUsers((prev) =>
                prev.some((existing) => existing.username === u.username)
                  ? prev
                  : [...prev, u]
              );
            }}
            onDeleteUser={(id) => {
              if (currentUser.role !== 'admin' || id === currentUser.id) return;
              setUsers((prev) => {
                const target = prev.find((u) => u.id === id);
                if (!target) return prev;
                const adminCount = prev.filter((u) => u.role === 'admin').length;
                if (target.role === 'admin' && adminCount <= 1) return prev;
                return prev.filter((u) => u.id !== id);
              });
            }}
            onLogout={() => {
              setCurrentUser(null);
              setSelectedTicker(null);
            }}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            settings={settings}
            onSaveSettings={setSettings}
            onResetDemoData={() => {
              setStocks(DEMO_STOCKS);
              setGrowthOverrides({});
              setLastRefreshTime(undefined);
              setApiNotice(null);
              pushToast(
                'Données démo restaurées',
                'Les 60 valeurs de référence ont été réinitialisées.',
                'info'
              );
            }}
            isDark={isDark}
            onToggleTheme={() => setIsDark((d) => !d)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800/80 py-4 px-4 sm:px-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span>
            Graham Terminal · Analyse quantitative selon la formule révisée de Benjamin Graham (1974)
          </span>
          <span>
            Outil d&apos;aide à l&apos;analyse — ne constitue pas un conseil en investissement.
          </span>
        </div>
      </footer>

      <StockDetailDrawer
        stock={selectedStock}
        aaaBondYieldPct={settings.aaaBondYieldPct}
        maxGrowthCapPct={settings.maxGrowthCapPct}
        hasApiKey={Boolean(settings.fmpApiKey.trim())}
        watchlistItem={selectedStock ? watchlistMap[selectedStock.ticker] : undefined}
        onClose={() => setSelectedTicker(null)}
        onChangeCustomGrowth={handleChangeCustomGrowth}
        onUpsertWatchlist={handleUpsertWatchlist}
        onRemoveWatchlist={handleRemoveWatchlist}
        onRefreshSingleFundamentals={handleRefreshSingleFundamentals}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }
        onSelectTicker={(ticker) => setSelectedTicker(ticker)}
        onOpenAlerts={() => setActiveView('alerts')}
      />
    </div>
  );
}
