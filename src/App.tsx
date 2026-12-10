import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  SESSION: 'graham_session_v1',
};

const ENV_FMP_API_KEY =
  (import.meta.env.VITE_FMP_API_KEY as string | undefined)?.trim() || '';

const ENV_ACCOUNTS_CONFIG =
  (import.meta.env.VITE_ACCOUNTS_CONFIG as string | undefined)?.trim() || '';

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

  const [activeView, setActiveView] = useState<ActiveTabView>('screener');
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

  const [stocks, setStocks] = useState<StockAsset[]>(STOCK_UNIVERSE);
  const stocksRef = useRef<StockAsset[]>(stocks);
  stocksRef.current = stocks;
  const [syncedMarkets, setSyncedMarkets] = useState<
    Record<MarketRegion, boolean>
  >({
    US: false,
    EU: false,
    ASIA: false,
  });
  const syncedMarketsRef = useRef(syncedMarkets);
  syncedMarketsRef.current = syncedMarkets;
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
  const [requirePea, setRequirePea] = useState(false);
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

  const pendingSyncCountRef = useRef(0);

  // Actualisation en direct via FMP (US) + flux gratuit Yahoo Finance (Europe, Asie, Chine)
  const syncMarket = useCallback(
    async (
      market: MarketRegion,
      options: { showToast?: boolean } = {}
    ): Promise<void> => {
      const cleanKey = settings.fmpApiKey.trim();
      pendingSyncCountRef.current += 1;
      setIsRefreshing(true);
      if (market === activeMarket) {
        setApiNotice(null);
      }

      try {
        const marketSlice = stocksRef.current.filter((s) => s.market === market);
        const result = await fetchFmpBatchQuotes(marketSlice, cleanKey);

        if (result.error) {
          if (market === activeMarket) {
            setApiNotice({ type: 'error', message: result.error });
            pushToast('Actualisation partielle', result.error, 'warning');
          }
          setSyncedMarkets((prev) => ({ ...prev, [market]: true }));
          return;
        }

        const updatedMap = new Map(
          result.updatedStocks.map((s) => [s.ticker, s])
        );

        let nextMerged: StockAsset[] = [];
        setStocks((prev) => {
          nextMerged = prev.map((s) => updatedMap.get(s.ticker) ?? s);
          return nextMerged;
        });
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
                `${result.updatedCount} valeurs mises à jour en direct sur le marché sélectionné.`,
                'info'
              );
            }
          }
        }

        if (nextMerged.length > 0) {
          evaluateWatchlistAlerts(nextMerged);
        }
      } finally {
        pendingSyncCountRef.current = Math.max(
          0,
          pendingSyncCountRef.current - 1
        );
        if (pendingSyncCountRef.current === 0) {
          setIsRefreshing(false);
        }
      }
    },
    [settings.fmpApiKey, activeMarket, evaluateWatchlistAlerts, pushToast]
  );

  const handleRefreshPrices = useCallback(() => {
    return syncMarket(activeMarket, { showToast: true });
  }, [syncMarket, activeMarket]);

  // Synchronisation automatique en direct dès la connexion sur les 3 marchés (US, EU, Asie)
  const syncMarketRef = useRef(syncMarket);
  syncMarketRef.current = syncMarket;

  const currentUserId = currentUser?.id ?? null;

  useEffect(() => {
    if (!currentUserId) return;
    void Promise.all([
      syncMarketRef.current('US', { showToast: false }),
      syncMarketRef.current('EU', { showToast: false }),
      syncMarketRef.current('ASIA', { showToast: false }),
    ]);
  }, [currentUserId]);

  // Synchronisation automatique si l'utilisateur bascule vers un marché pas encore synchronisé
  useEffect(() => {
    if (!currentUser) return;
    if (!syncedMarketsRef.current[activeMarket]) {
      void syncMarketRef.current(activeMarket, { showToast: false });
    }
  }, [currentUser, activeMarket]);

  // Boucle de rafraîchissement automatique configurable (1 min, 5 min, 15 min)
  const refreshRef = useRef(handleRefreshPrices);
  refreshRef.current = handleRefreshPrices;

  useEffect(() => {
    if (!currentUser || settings.refreshInterval === 'OFF') return;
    const minutes = parseInt(settings.refreshInterval, 10);
    if (Number.isNaN(minutes) || minutes <= 0) return;

    const intervalMs = minutes * 60_000;
    const timer = window.setInterval(() => {
      void refreshRef.current();
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [currentUser, settings.refreshInterval]);

  // Actualisation des ratios TTM pour une action unique depuis le panneau détail
  const handleRefreshSingleFundamentals = useCallback(
    async (ticker: string) => {
      const cleanKey = settings.fmpApiKey.trim();
      const patch = await fetchSingleStockFundamentals(ticker, cleanKey);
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
            ? { ...s, ...patch, lastUpdated: new Date().toISOString(), isLive: true }
            : s
        )
      );
      pushToast(
        'Fondamentaux actualisés',
        `BPA, PER, dette et dividende mis à jour pour ${ticker}.`,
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
    setSortField('marginOfSafetyPct');
    setSortDirection('desc');
  };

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
    if (view === 'alerts' && unreadAlertsCount > 0) {
      // Marque les alertes comme lues à l'ouverture? Gardons un bouton explicite ou marquons après lecture : laissons le bouton "Tout marquer comme lu" visible pour que l'utilisateur voie quelles alertes sont nouvelles !
    }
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
            onResetLocalAdjustments={() => {
              setStocks(STOCK_UNIVERSE);
              setGrowthOverrides({});
              setSyncedMarkets({ US: false, EU: false, ASIA: false });
              setLastRefreshTime(undefined);
              setApiNotice(null);
              void Promise.all([
                syncMarket('US', { showToast: false }),
                syncMarket('EU', { showToast: false }),
                syncMarket('ASIA', { showToast: false }),
              ]).then(() => {
                pushToast(
                  'Données synchronisées',
                  'Vos taux personnalisés ont été réinitialisés et les cours en direct ont été actualisés.',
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
