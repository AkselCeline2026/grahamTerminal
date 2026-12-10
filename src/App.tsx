import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdvisorView } from './components/AdvisorView';
import { AlertsHistoryView } from './components/AlertsHistoryView';
import { AuthGate } from './components/AuthGate';
import { CompareDrawer } from './components/CompareDrawer';
import { FilterToolbar, StrategyPreset } from './components/FilterToolbar';
import { MarketOverview } from './components/MarketOverview';
import { SettingsView } from './components/SettingsView';
import { StockDetailDrawer } from './components/StockDetailDrawer';
import { StockTable } from './components/StockTable';
import { ToastMessage, ToastStack } from './components/ToastStack';
import { ActiveTabView, TopBar } from './components/TopBar';
import { UsersView } from './components/UsersView';
import { WatchlistView } from './components/WatchlistView';
import {
  SessionUser,
  StoredUser,
  decodeInvitePayload,
  generateSaltHex,
  hashPassword,
  mergeUsersSafely,
  parsePortableUsersJson,
} from './utils/auth';
import { STOCK_UNIVERSE } from './data/stockUniverse';
import {
  fetchFmpBatchQuotes,
  fetchSingleStockFundamentals,
  fetchTwelveDataQuotes,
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
import { parseMarketImport } from './utils/marketImport';
import { enrichStocks, needsSectorValuation } from './utils/graham';

const STORAGE_KEYS = {
  THEME: 'graham_theme_pref',
  SETTINGS: 'graham_settings',
  WATCHLIST: 'graham_watchlist',
  ALERTS: 'graham_alert_history',
  GROWTH_OVERRIDES: 'graham_growth_overrides',
  USERS: 'graham_users_v1',
  SESSION: 'graham_session_v1',
  MARKET_IMPORT: 'graham_market_import_v1',
};

const ENV_ACCOUNTS_CONFIG =
  (import.meta.env.VITE_ACCOUNTS_CONFIG as string | undefined)?.trim() || '';

const DEFAULT_SETTINGS: GrahamSettings = {
  aaaBondYieldPct: 6.08,
  maxGrowthCapPct: 5,
  fmpApiKey: '',
  twelveApiKey: '',
  rememberMarketKeys: false,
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

function extractInviteFromLocationHash(): StoredUser | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.hash.match(/^#access=([A-Za-z0-9_-]+)$/);
  if (!match) return null;
  return decodeInvitePayload(match[1]);
}

function getInitialUsersAndInvite(): {
  initialUsers: StoredUser[];
  initialInvite: StoredUser | null;
} {
  const localUsers = loadFromStorage<StoredUser[]>(STORAGE_KEYS.USERS, []);
  const envUsers = parsePortableUsersJson(ENV_ACCOUNTS_CONFIG);
  const invite = extractInviteFromLocationHash();
  let merged = mergeUsersSafely(localUsers, envUsers);
  if (invite) {
    merged = mergeUsersSafely(merged, [invite]);
  }
  return { initialUsers: merged, initialInvite: invite };
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.THEME) === 'dark';
    } catch {
      return false;
    }
  });

  const [activeView, setActiveView] = useState<ActiveTabView>('advisor');
  const [activeMarket, setActiveMarket] = useState<MarketRegion>('US');

  const [{ initialUsers, initialInvite }] = useState(getInitialUsersAndInvite);
  const [invitedUser, setInvitedUser] = useState<StoredUser | null>(initialInvite);
  const [users, setUsers] = useState<StoredUser[]>(initialUsers);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(() => {
    if (initialInvite) {
      return null;
    }
    const savedSession = loadFromStorage<SessionUser | null>(
      STORAGE_KEYS.SESSION,
      null
    );
    if (!savedSession) return null;
    const matched = initialUsers.find((u) => u.id === savedSession.id);
    if (!matched || matched.active === false) return null;
    return {
      id: matched.id,
      username: matched.username,
      displayName: matched.displayName,
      role: matched.role,
    };
  });

  const [localMarket, setLocalMarket] = useState<Record<string, Partial<StockAsset>>>(() => {
    const saved = loadFromStorage<Record<string, Partial<StockAsset>>>(STORAGE_KEYS.MARKET_IMPORT, {});
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  });
  const [stocks, setStocks] = useState<StockAsset[]>(() =>
    STOCK_UNIVERSE.map((stock) => ({ ...stock, ...localMarket[stock.ticker] }))
  );
  const stocksRef = useRef<StockAsset[]>(stocks);
  stocksRef.current = stocks;
  const [syncedMarkets, setSyncedMarkets] = useState<
    Record<MarketRegion, boolean>
  >({
    US: false,
    EU: false,
    ASIA: false,
  });
  const [settings, setSettings] = useState<GrahamSettings>(() => {
    const loaded = loadFromStorage<GrahamSettings>(
      STORAGE_KEYS.SETTINGS,
      DEFAULT_SETTINGS
    );
    return {
      ...DEFAULT_SETTINGS,
      ...loaded,
      maxGrowthCapPct: Math.max(0, Math.min(5, loaded.maxGrowthCapPct ?? DEFAULT_SETTINGS.maxGrowthCapPct)),
      fmpApiKey: loaded.rememberMarketKeys && typeof loaded.fmpApiKey === 'string' ? loaded.fmpApiKey : '',
      twelveApiKey: loaded.rememberMarketKeys && typeof loaded.twelveApiKey === 'string' ? loaded.twelveApiKey : '',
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
  const [requirePea, setRequirePea] = useState(false);
  const [sortField, setSortField] = useState<SortField>('recommendation');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // État réseau / notifications / panneau détail
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCheckingCandidates, setIsCheckingCandidates] = useState(false);
  const [checkedTickers, setCheckedTickers] = useState<Set<string>>(() => new Set());
  const [lastRefreshTime, setLastRefreshTime] = useState<string | undefined>(
    undefined
  );
  const [apiNotice, setApiNotice] = useState<{
    type: 'info' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [comparedTickers, setComparedTickers] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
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
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings.rememberMarketKeys
        ? settings
        : { ...settings, fmpApiKey: '', twelveApiKey: '' }));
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
    if (
      typeof window !== 'undefined' &&
      window.location.hash.startsWith('#access=')
    ) {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    } catch {
      // Ignore
    }
  }, [users]);

  useEffect(() => {
    if (!currentUser) return;
    const matched = users.find((u) => u.id === currentUser.id);
    if (!matched || matched.active === false) {
      setCurrentUser(null);
    }
  }, [users, currentUser]);

  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(currentUser));
      } else {
        localStorage.removeItem(STORAGE_KEYS.SESSION);
      }
    } catch {
      // Ignore
    }
  }, [currentUser]);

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

  const [valuationClock, setValuationClock] = useState(Date.now);
  useEffect(() => {
    const refreshClock = () => setValuationClock(Date.now());
    const timer = window.setInterval(refreshClock, 60_000);
    window.addEventListener('focus', refreshClock);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshClock);
    };
  }, []);

  const enrichedAllStocks = useMemo(
    () => enrichStocks(stocks, settings.aaaBondYieldPct, settings.maxGrowthCapPct, growthOverrides, Date.now()),
    [stocks, settings.aaaBondYieldPct, settings.maxGrowthCapPct, growthOverrides, valuationClock]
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
        if (!st?.marketPriceAt) continue;

        const mos = st.graham.marginOfSafetyPct;
        const matched =
          rule.conditionType === 'MIN_MOS'
            ? !st.graham.provisional && mos !== null && mos >= rule.thresholdValue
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
          settings.browserNotificationsEnabled &&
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
      settings.browserNotificationsEnabled,
      growthOverrides,
      pushToast,
    ]
  );

  const pendingMarketsRef = useRef(new Set<MarketRegion>());

  // Actualisation des cotations depuis le navigateur
  const syncMarket = useCallback(
    async (
      market: MarketRegion,
      options: { showToast?: boolean } = {}
    ): Promise<void> => {
      const cleanKey = settings.fmpApiKey.trim();
      const twelveKey = market === 'US' ? settings.twelveApiKey.trim() : '';
      if (!cleanKey && !twelveKey) {
        setSyncedMarkets((previous) => previous[market] ? previous : { ...previous, [market]: true });
        if (options.showToast) pushToast('Source de données requise', 'Configure un fournisseur pour ce marché ou importe des cours dans Paramètres.', 'warning');
        return;
      }
      if (pendingMarketsRef.current.has(market)) return;
      pendingMarketsRef.current.add(market);
      setIsRefreshing(true);
      if (market === activeMarket) {
        setApiNotice(null);
      }

      try {
        const query = searchQuery.trim().toUpperCase();
        const priority = (stock: StockAsset) => {
          if (query && stock.ticker.toUpperCase() === query) return 4;
          if (query && stock.name.toUpperCase().includes(query)) return 3;
          if (stock.ticker === selectedTicker) return 2;
          return watchlistMap[stock.ticker] ? 1 : 0;
        };
        const marketSlice = stocksRef.current.filter((stock) => stock.market === market)
          .sort((a, b) => priority(b) - priority(a));
        const result = twelveKey
          ? await fetchTwelveDataQuotes(marketSlice, twelveKey)
          : await fetchFmpBatchQuotes(marketSlice, cleanKey);

        if (result.error) {
          setStocks((previous) => previous.map((stock) =>
            stock.market === market && stock.priceUpdated ? { ...stock, priceUpdated: false } : stock
          ));
          if (market === activeMarket) {
            setApiNotice({ type: 'error', message: result.error });
            pushToast('Actualisation partielle', result.error, 'warning');
          }
          setSyncedMarkets((prev) => ({ ...prev, [market]: true }));
          return;
        }

        const updatedMap = new Map(
          result.updatedStocks
            .filter((stock) => stock.lastUpdated === result.timestamp && stock.isLive)
            .map((stock) => [stock.ticker, stock])
        );
        const mergeQuotes = (previous: StockAsset[]) => previous.map((stock) => {
          if (stock.market !== market) return stock;
          const quote = updatedMap.get(stock.ticker);
          if (!quote || (stock.marketPriceAt && (!quote.marketPriceAt || quote.marketPriceAt < stock.marketPriceAt))) {
            return stock.priceUpdated ? { ...stock, priceUpdated: false } : stock;
          }
          return {
            ...stock,
            price: quote.price,
            dayChangePct: quote.dayChangePct,
            marketPriceAt: quote.marketPriceAt,
            quoteSource: quote.quoteSource,
            quoteEpsTTM: quote.quoteEpsTTM,
            epsTTM: quote.quoteEpsTTM ?? stock.epsTTM,
            peRatio: quote.peRatio,
            dividendYieldPct: quote.dividendYieldPct,
            lastUpdated: quote.lastUpdated,
            isLive: quote.isLive,
            priceUpdated: true,
          };
        });
        setStocks(mergeQuotes);
        const updatedStocks = mergeQuotes(stocksRef.current).filter((stock) =>
          stock.market === market && stock.priceUpdated
        );
        setSyncedMarkets((prev) => ({ ...prev, [market]: true }));
        setLastRefreshTime(result.timestamp);

        if (market === activeMarket) {
          if (result.warning) {
            setApiNotice({ type: 'warning', message: result.warning });
          } else {
            setApiNotice(null);
            if (options.showToast) {
              pushToast(
                `Cours actualisés (${result.sourceLabel})`,
                `${result.updatedCount} valeurs mises à jour sur le marché sélectionné.`,
                'info'
              );
            }
          }
        }

        evaluateWatchlistAlerts(updatedStocks);
      } finally {
        pendingMarketsRef.current.delete(market);
        if (pendingMarketsRef.current.size === 0) {
          setIsRefreshing(false);
        }
      }
    },
    [settings.fmpApiKey, settings.twelveApiKey, activeMarket, evaluateWatchlistAlerts, pushToast, searchQuery, selectedTicker, watchlistMap]
  );

  const handleRefreshPrices = useCallback(() => {
    return syncMarket(activeMarket, { showToast: true });
  }, [syncMarket, activeMarket]);

  const syncMarketRef = useRef(syncMarket);
  syncMarketRef.current = syncMarket;
  const currentUserId = currentUser?.id ?? null;

  useEffect(() => {
    if (!currentUserId) return;
    if (activeView === 'screener') {
      if (activeMarket === 'US' && settings.twelveApiKey) {
        setSyncedMarkets((previous) => previous.US ? previous : { ...previous, US: true });
        return;
      }
      void syncMarketRef.current(activeMarket, { showToast: false });
    }
  }, [currentUserId, activeMarket, activeView, settings.fmpApiKey, settings.twelveApiKey]);

  // Boucle de rafraîchissement automatique configurable (1 min, 5 min, 15 min)
  const refreshRef = useRef(handleRefreshPrices);
  refreshRef.current = handleRefreshPrices;

  useEffect(() => {
    if (!currentUser || !settings.fmpApiKey || settings.refreshInterval === 'OFF' ||
        (activeMarket === 'US' && settings.twelveApiKey)) return;
    const minutes = parseInt(settings.refreshInterval, 10);
    if (Number.isNaN(minutes) || minutes <= 0) return;

    const intervalMs = minutes * 60_000;
    const timer = window.setInterval(() => {
      void refreshRef.current();
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [currentUser, activeMarket, settings.fmpApiKey, settings.twelveApiKey, settings.refreshInterval]);

  // Actualisation des ratios TTM pour une action unique depuis le panneau détail
  const handleRefreshSingleFundamentals = useCallback(
    async (ticker: string) => {
      const cleanKey = settings.fmpApiKey.trim();
      const stock = stocksRef.current.find((entry) => entry.ticker === ticker);
      if (!stock) return;
      if (!cleanKey) {
        pushToast('Source de données requise', 'Ajoute une clé FMP ou importe les données dans Paramètres.', 'warning');
        return;
      }
      const patch = await fetchSingleStockFundamentals(stock, cleanKey);
      if (!patch) {
        pushToast(
          'Ratios TTM indisponibles',
          `Impossible de récupérer les ratios TTM détaillés pour ${ticker}.`,
          'warning'
        );
        return;
      }
      setStocks((prev) =>
        prev.map((s) =>
          s.ticker === ticker
            ? { ...s, ...patch }
            : s
        )
      );
      const periods = patch.financialHistory?.periods.length ?? 0;
      pushToast(
        periods === 3 ? 'Historique financier chargé' : 'Historique financier partiel',
        `${ticker} · ${periods} exercice(s) disponibles. Consulte la fiche pour voir les critères du signal.`,
        periods === 3 ? 'info' : 'warning'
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
      if (activeMarket === 'EU' && requirePea && !s.peaEligible) return false;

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
          case 'conservativeMarginPct':
            return item.graham.conservativeMarginPct ?? -Infinity;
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
      if (va === vb && sortField === 'recommendation') {
        return (b.graham.conservativeMarginPct ?? b.graham.marginOfSafetyPct ?? -Infinity) -
          (a.graham.conservativeMarginPct ?? a.graham.marginOfSafetyPct ?? -Infinity) || 0;
      }
      return ((va as number) - (vb as number)) * dir || 0;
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
    activeMarket,
    requirePea,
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
    setRequirePea(false);
  };

  const handleApplyPreset = (preset: StrategyPreset) => {
    setSearchQuery('');
    setSelectedSector('ALL');
    if (preset === 'DEFENSIVE_30') {
      setSelectedRecommendation('ALL');
      setMosFilter('GTE_30');
      setRequireLowPE(true);
      setRequireLowDebt(true);
      setRequireDividend(true);
    } else if (preset === 'STRONG_BUY') {
      setSelectedRecommendation('STRONG_BUY');
      setMosFilter('ALL');
      setRequireLowPE(false);
      setRequireLowDebt(false);
      setRequireDividend(false);
    } else if (preset === 'VALUE_DIV') {
      setSelectedRecommendation('ALL');
      setMosFilter('GTE_20');
      setRequireLowPE(false);
      setRequireLowDebt(false);
      setRequireDividend(true);
    }
    setSortField(preset === 'STRONG_BUY' ? 'conservativeMarginPct' : 'marginOfSafetyPct');
    setSortDirection('desc');
  };

  const screenCandidates = filteredAndSortedStocks
    .filter((stock) => !needsSectorValuation(stock) && stock.epsTTM > 0 &&
      stock.graham.provisional && !checkedTickers.has(stock.ticker))
    .sort((a, b) => (b.graham.marginOfSafetyPct ?? -Infinity) - (a.graham.marginOfSafetyPct ?? -Infinity) || 0)
    .slice(0, 9);

  const handleCheckCandidates = async () => {
    setIsCheckingCandidates(true);
    const patches = new Map<string, Partial<StockAsset>>();
    try {
      for (let index = 0; index < screenCandidates.length; index += 3) {
        const batch = screenCandidates.slice(index, index + 3);
        await Promise.all(batch.map(async (stock) => {
          const patch = await fetchSingleStockFundamentals(stock, settings.fmpApiKey);
          if (patch) patches.set(stock.ticker, patch);
        }));
      }
      setStocks((previous) => previous.map((stock) => {
        const patch = patches.get(stock.ticker);
        return patch ? { ...stock, ...patch } : stock;
      }));
      setCheckedTickers((previous) => new Set([...previous, ...screenCandidates.map(({ ticker }) => ticker)]));
      const complete = [...patches.values()].filter((patch) => patch.financialHistory?.periods.length === 3).length;
      pushToast(
        'Vérification terminée',
        `${complete} historique(s) de trois exercices sur ${screenCandidates.length} titres contrôlés.`,
        complete === screenCandidates.length ? 'info' : 'warning'
      );
    } finally {
      setIsCheckingCandidates(false);
    }
  };

  const handleImportMarket = async (file: File) => {
    if (file.size > 2_000_000) throw new Error('Choisis un fichier JSON de moins de 2 Mo.');
    const patches = parseMarketImport(await file.text(), STOCK_UNIVERSE);
    setStocks((previous) => previous.map((stock) => {
      const patch = patches[stock.ticker];
      return patch ? { ...stock, ...patch, priceUpdated: patch.price === undefined && Boolean(stock.priceUpdated) } : stock;
    }));
    setLocalMarket((previous) => {
      const updated = { ...previous };
      for (const [ticker, patch] of Object.entries(patches)) updated[ticker] = { ...updated[ticker], ...patch };
      return updated;
    });
    setCheckedTickers(new Set());
    evaluateWatchlistAlerts(stocksRef.current.filter((stock) => patches[stock.ticker]).map((stock) => ({
      ...stock, ...patches[stock.ticker],
    })));
    return Object.keys(patches).length;
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.MARKET_IMPORT, JSON.stringify(localMarket));
    } catch {
      // L’import reste utilisable pendant la session.
    }
  }, [localMarket]);

  const handleToggleCompare = (ticker: string) => {
    setComparedTickers((prev) => {
      if (prev.includes(ticker)) {
        return prev.filter((t) => t !== ticker);
      }
      if (prev.length >= 3) return prev;
      return [...prev, ticker];
    });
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

  const comparedStocks = useMemo(
    () =>
      comparedTickers
        .map((t) => enrichedAllStocks.find((s) => s.ticker === t))
        .filter((s): s is EnrichedStock => Boolean(s)),
    [enrichedAllStocks, comparedTickers]
  );

  const unreadAlertsCount = useMemo(
    () => alertHistory.filter((a) => !a.read).length,
    [alertHistory]
  );

  const handleSelectView = (view: ActiveTabView) => {
    setActiveView(view);
  };

  if (!currentUser) {
    return (
      <AuthGate
        users={users}
        invitedUser={invitedUser}
        onCreateFirstAdmin={(admin) => setUsers([admin])}
        onImportUsers={(imported) =>
          setUsers((prev) => mergeUsersSafely(prev, imported))
        }
        onAuthenticated={(sessionUser) => {
          setInvitedUser(null);
          setCurrentUser(sessionUser);
          setActiveView('advisor');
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
              quoteSource={activeMarket === 'US' && settings.twelveApiKey ? 'Twelve Data · manuel' : settings.fmpApiKey ? 'Financial Modeling Prep' : 'Données locales et de référence'}
              isRefreshing={isRefreshing}
              manualQuotesOnly={activeMarket === 'US' && Boolean(settings.twelveApiKey)}
              lastRefreshTime={lastRefreshTime}
              refreshInterval={settings.refreshInterval}
              onChangeRefreshInterval={(val: RefreshIntervalOption) =>
                setSettings((prev) => ({ ...prev, refreshInterval: val }))
              }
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
              showPeaFilter={activeMarket === 'EU'}
              requirePea={requirePea}
              onTogglePea={() => setRequirePea((v) => !v)}
              totalCount={marketStocks.length}
              filteredCount={filteredAndSortedStocks.length}
              onApplyPreset={handleApplyPreset}
              onResetFilters={handleResetFilters}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#111827]">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Vérifie les fondamentaux des titres filtrés les plus décotés. « Fortement acheter » exige une décote prudente d’au moins 30 %.
              </p>
              <button
                type="button"
                onClick={handleCheckCandidates}
                disabled={!settings.fmpApiKey || isCheckingCandidates || screenCandidates.length === 0}
                className="rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {!settings.fmpApiKey
                  ? 'Clé FMP requise'
                  : isCheckingCandidates
                  ? 'Vérification en cours…'
                  : screenCandidates.length
                    ? `Vérifier ${screenCandidates.length} titre(s)`
                    : 'Aucun titre à vérifier dans ce filtre'}
              </button>
            </div>

            <StockTable
              stocks={filteredAndSortedStocks}
              sortField={sortField}
              sortDirection={sortDirection}
              onSort={handleSort}
              onSelectStock={(st) => setSelectedTicker(st.ticker)}
              watchlistMap={watchlistMap}
              onQuickWatchlist={handleQuickWatchlist}
              comparedTickers={comparedTickers}
              onToggleCompare={handleToggleCompare}
              onOpenCompare={() => setIsCompareOpen(true)}
              onClearCompare={() => {
                setComparedTickers([]);
                setIsCompareOpen(false);
              }}
              isRefreshing={isRefreshing}
              isInitialLoading={!syncedMarkets[activeMarket]}
              onResetFilters={handleResetFilters}
            />
          </>
        )}

        {activeView === 'advisor' && (
          <AdvisorView
            key={currentUser.id}
            stocks={enrichedAllStocks}
            storageKey={`graham_advisor_v1:${currentUser.id}`}
            onSelectStock={(stock) => setSelectedTicker(stock.ticker)}
            onOpenScreener={() => setActiveView('screener')}
            onOpenSettings={() => setActiveView('settings')}
          />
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
              setUsers((prev) => mergeUsersSafely(prev, [u]));
            }}
            onAddUsersBatch={(newUsers) => {
              if (currentUser.role !== 'admin') return;
              setUsers((prev) => mergeUsersSafely(prev, newUsers));
            }}
            onUpdateUser={(id, patch) => {
              if (currentUser.role !== 'admin' || id === currentUser.id) return;
              setUsers((prev) => {
                const target = prev.find((u) => u.id === id);
                if (!target) return prev;
                const adminCount = prev.filter((u) => u.role === 'admin').length;
                if (
                  target.role === 'admin' &&
                  adminCount <= 1 &&
                  (patch.role === 'member' || patch.active === false)
                ) {
                  return prev;
                }
                return prev.map((u) => (u.id === id ? { ...u, ...patch } : u));
              });
            }}
            onResetUserPassword={async (id, newPassword) => {
              if (currentUser.role !== 'admin') return;
              const saltHex = generateSaltHex();
              const passwordHashHex = await hashPassword(newPassword, saltHex);
              setUsers((prev) =>
                prev.map((u) =>
                  u.id === id ? { ...u, saltHex, passwordHashHex } : u
                )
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
            onImportUsers={(imported) => {
              if (currentUser.role !== 'admin') return;
              setUsers((prev) => mergeUsersSafely(prev, imported));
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
            onImportMarket={handleImportMarket}
            onResetLocalAdjustments={() => {
              setStocks(STOCK_UNIVERSE.map((stock) => ({ ...stock, ...localMarket[stock.ticker] })));
              setCheckedTickers(new Set());
              setGrowthOverrides({});
              setSyncedMarkets({ US: false, EU: false, ASIA: false });
              setLastRefreshTime(undefined);
              setApiNotice(null);
              void syncMarket(activeMarket, { showToast: false }).then(() => {
                pushToast(
                  'Ajustements réinitialisés',
                  'Les hypothèses de croissance personnalisées ont été effacées.',
                  'info'
                );
              });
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
          <span>Analyse et simulation personnelles</span>
        </div>
      </footer>

      <StockDetailDrawer
        stock={selectedStock}
        aaaBondYieldPct={settings.aaaBondYieldPct}
        maxGrowthCapPct={settings.maxGrowthCapPct}
        watchlistItem={selectedStock ? watchlistMap[selectedStock.ticker] : undefined}
        onClose={() => setSelectedTicker(null)}
        onChangeCustomGrowth={handleChangeCustomGrowth}
        onUpsertWatchlist={handleUpsertWatchlist}
        onRemoveWatchlist={handleRemoveWatchlist}
        onRefreshSingleFundamentals={handleRefreshSingleFundamentals}
        onOpenDataSettings={() => { setSelectedTicker(null); setActiveView('settings'); }}
        hasApiKey={Boolean(settings.fmpApiKey.trim())}
      />

      <CompareDrawer
        isOpen={isCompareOpen}
        stocks={comparedStocks}
        onClose={() => setIsCompareOpen(false)}
        onRemoveTicker={(ticker) => {
          setComparedTickers((prev) => {
            const next = prev.filter((t) => t !== ticker);
            if (next.length < 2) setIsCompareOpen(false);
            return next;
          });
        }}
        onSelectStock={(st) => setSelectedTicker(st.ticker)}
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
