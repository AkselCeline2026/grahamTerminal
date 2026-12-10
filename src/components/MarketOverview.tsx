import { Download, Moon, Sun, Activity, Clock } from 'lucide-react';
import { EnrichedStock, MarketRegion, RefreshIntervalOption } from '../types/stock';
import { formatPct, formatTime } from '../utils/formatters';

interface MarketOverviewProps {
  activeMarket: MarketRegion;
  onSelectMarket: (market: MarketRegion) => void;
  marketStocks: EnrichedStock[];
  hasApiKey: boolean;
  lastRefreshTime?: string;
  refreshInterval: RefreshIntervalOption;
  onChangeRefreshInterval: (val: RefreshIntervalOption) => void;
  onSimulateMarketTick: () => void;
  onExportCsv: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onSelectStock: (stock: EnrichedStock) => void;
  apiNotice: { type: 'info' | 'warning' | 'error'; message: string } | null;
}

const MARKETS: { id: MarketRegion; label: string; subtitle: string }[] = [
  {
    id: 'US',
    label: 'Marché Américain',
    subtitle: 'NYSE / NASDAQ · USD ($)',
  },
  {
    id: 'EU',
    label: 'Marché Européen',
    subtitle: 'Euronext / Xetra / LSE · EUR (€) / GBP (£)',
  },
  {
    id: 'ASIA',
    label: 'Marché Asiatique',
    subtitle: 'Tokyo / Hong Kong / Séoul · JPY (¥) / HKD ($) / KRW (₩)',
  },
];

export function MarketOverview({
  activeMarket,
  onSelectMarket,
  marketStocks,
  hasApiKey,
  lastRefreshTime,
  refreshInterval,
  onChangeRefreshInterval,
  onSimulateMarketTick,
  onExportCsv,
  isDark,
  onToggleTheme,
  onSelectStock,
  apiNotice,
}: MarketOverviewProps) {
  const validMosStocks = marketStocks.filter(
    (s) => s.graham.marginOfSafetyPct !== null
  );
  const bargains20 = validMosStocks.filter(
    (s) => (s.graham.marginOfSafetyPct ?? -Infinity) >= 20
  );
  const defensive3of3 = marketStocks.filter(
    (s) => s.graham.defensiveScore === 3
  );

  const avgMos =
    validMosStocks.length > 0
      ? validMosStocks.reduce(
          (acc, s) => acc + (s.graham.marginOfSafetyPct ?? 0),
          0
        ) / validMosStocks.length
      : null;

  const bestBargain =
    validMosStocks.length > 0
      ? [...validMosStocks].sort(
          (a, b) =>
            (b.graham.marginOfSafetyPct ?? -Infinity) -
            (a.graham.marginOfSafetyPct ?? -Infinity)
        )[0]
      : null;

  return (
    <section className="space-y-4">
      {/* Onglets Marchés + Barre utilitaire du terminal */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* 3 onglets principaux */}
        <div
          role="tablist"
          aria-label="Sélection du marché régional"
          className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-lg bg-slate-200/75 dark:bg-[#141B29] border border-slate-300/60 dark:border-slate-800"
        >
          {MARKETS.map((m) => {
            const active = activeMarket === m.id;
            return (
              <button
                key={m.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onSelectMarket(m.id)}
                className={`px-3.5 py-2 rounded-md text-left transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  active
                    ? 'bg-white dark:bg-[#1E293B] text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="block text-xs sm:text-sm font-semibold">
                  {m.label}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {m.subtitle}
                </span>
              </button>
            );
          })}
        </div>

        {/* Barre utilitaire : Source, Auto-refresh, Simulation démo, Export CSV, Thème */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="text-xs text-slate-600 dark:text-slate-400 mr-1">
            <span>
              {hasApiKey
                ? 'FMP (US) + Flux gratuit (EU/Asie)'
                : 'Flux gratuit · 60 valeurs'}
            </span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {lastRefreshTime ? `Maj ${formatTime(lastRefreshTime)}` : 'Cours de référence'}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs">
            <Clock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <label htmlFor="auto-refresh-select" className="text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Auto :
            </label>
            <select
              id="auto-refresh-select"
              value={refreshInterval}
              onChange={(e) =>
                onChangeRefreshInterval(e.target.value as RefreshIntervalOption)
              }
              className="bg-transparent text-slate-900 dark:text-slate-100 font-medium focus:outline-none cursor-pointer"
            >
              <option value="OFF" className="bg-white dark:bg-slate-900">Manuel</option>
              <option value="1" className="bg-white dark:bg-slate-900">1 min</option>
              <option value="5" className="bg-white dark:bg-slate-900">5 min</option>
              <option value="15" className="bg-white dark:bg-slate-900">15 min</option>
            </select>
          </div>

          {!hasApiKey && (
            <button
              type="button"
              onClick={onSimulateMarketTick}
              title="Simule une variation des cours pour tester vos alertes en Mode Démo"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-[#192234] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Activity className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Simuler variation</span>
            </button>
          )}

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-[#192234] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exporter en CSV</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-[#192234] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>Clair</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
                <span>Sombre</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Notice API éventuelle */}
      {apiNotice && (
        <div
          role="status"
          className={`px-4 py-2.5 rounded-md border text-xs flex items-center justify-between gap-4 ${
            apiNotice.type === 'error'
              ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
              : apiNotice.type === 'warning'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                : 'bg-blue-500/10 border-blue-500/30 text-blue-800 dark:text-blue-300'
          }`}
        >
          <span>{apiNotice.message}</span>
        </div>
      )}

      {/* 4 cartes KPI récapitulatives par marché */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Univers analysé
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
              {marketStocks.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {defensive3of3.length} profil(s) défensif(s) 3/3
            </span>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Opportunités (Marge ≥ 20 %)
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {bargains20.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {marketStocks.length > 0
                ? `${Math.round((bargains20.length / marketStocks.length) * 100)} % du marché`
                : '0 %'}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Marge de sécurité moyenne
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                avgMos !== null && avgMos >= 20
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : avgMos !== null && avgMos >= 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatPct(avgMos)}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {avgMos !== null && avgMos >= 0 ? 'Décote globale' : 'Prime globale'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => bestBargain && onSelectStock(bestBargain)}
          disabled={!bestBargain}
          className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-blue-500/50 dark:hover:border-blue-500/50 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Meilleure décote Graham
          </div>
          {bestBargain ? (
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-mono text-xl font-semibold text-slate-900 dark:text-slate-50 truncate">
                {bestBargain.ticker}
              </span>
              <span className="font-mono text-base font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                {formatPct(bestBargain.graham.marginOfSafetyPct)}
              </span>
            </div>
          ) : (
            <div className="mt-1.5 font-mono text-xl text-slate-400">N/A</div>
          )}
        </button>
      </div>
    </section>
  );
}
