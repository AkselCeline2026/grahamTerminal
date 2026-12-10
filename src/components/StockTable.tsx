import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bell,
  ChevronLeft,
  ChevronRight,
  Scale,
  SlidersHorizontal,
} from 'lucide-react';
import {
  EnrichedStock,
  SortDirection,
  SortField,
  WatchlistItem,
} from '../types/stock';
import { formatPct, formatPrice, formatRatio } from '../utils/formatters';

interface StockTableProps {
  stocks: EnrichedStock[];
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
  onSelectStock: (stock: EnrichedStock) => void;
  watchlistMap: Record<string, WatchlistItem>;
  onQuickWatchlist: (stock: EnrichedStock) => void;
  comparedTickers: string[];
  onToggleCompare: (ticker: string) => void;
  onOpenCompare: () => void;
  onClearCompare: () => void;
  isRefreshing: boolean;
  isInitialLoading?: boolean;
  onResetFilters: () => void;
}

export function StockTable({
  stocks,
  sortField,
  sortDirection,
  onSort,
  onSelectStock,
  watchlistMap,
  onQuickWatchlist,
  comparedTickers,
  onToggleCompare,
  onOpenCompare,
  onClearCompare,
  isRefreshing,
  isInitialLoading = false,
  onResetFilters,
}: StockTableProps) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<50 | 100 | 0>(50);

  const effectiveSize = pageSize === 0 ? Math.max(1, stocks.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(stocks.length / effectiveSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [stocks.length, sortField, sortDirection]);

  const startIndex = (safePage - 1) * effectiveSize;
  const visibleStocks =
    pageSize === 0 ? stocks : stocks.slice(startIndex, startIndex + effectiveSize);

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return (
        <ArrowUpDown
          className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0"
          aria-hidden="true"
        />
      );
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
    );
  };

  const HeaderButton = ({
    field,
    label,
    align = 'right',
    title,
  }: {
    field: SortField;
    label: string;
    align?: 'left' | 'right';
    title?: string;
  }) => (
    <button
      type="button"
      onClick={() => onSort(field)}
      title={title}
      className={`inline-flex items-center gap-1 font-medium hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap ${
        align === 'right' ? 'justify-end ml-auto' : 'justify-start'
      }`}
    >
      <span>{label}</span>
      {renderSortIcon(field)}
    </button>
  );

  if (isInitialLoading || (isRefreshing && stocks.length === 0)) {
    return (
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="p-4 space-y-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-10 rounded bg-slate-100 dark:bg-slate-800/60 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (stocks.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-12 text-center">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          Aucune action ne correspond aux critères sélectionnés.
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Essayez d&apos;assouplir le seuil de marge de sécurité ou les filtres défensifs de Graham.
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-4 px-4 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors"
        >
          Réinitialiser les filtres
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
      {comparedTickers.length > 0 && (
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-blue-50/70 dark:bg-blue-950/20 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
            <Scale className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>
              <strong className="font-mono">{comparedTickers.join(' · ')}</strong>{' '}
              ({comparedTickers.length}/3 sélectionnée{comparedTickers.length > 1 ? 's' : ''})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClearCompare}
              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
            >
              Effacer
            </button>
            <button
              type="button"
              onClick={onOpenCompare}
              disabled={comparedTickers.length < 2}
              className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium transition-colors"
            >
              Comparer côte à côte
            </button>
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0E1420] text-[11px] text-slate-600 dark:text-slate-400">
              <th className="py-2.5 pl-3 pr-1 font-medium w-8" title="Sélectionner jusqu'à 3 actions à comparer">
                <span className="sr-only">Comparer</span>
              </th>
              <th className="py-2.5 px-3 font-medium">
                <HeaderButton field="ticker" label="Titre / Secteur" align="left" />
              </th>
              <th className="py-2.5 px-3 text-right font-medium">
                <HeaderButton field="price" label="Cours" />
              </th>
              <th className="py-2.5 px-3 text-right font-medium">
                <HeaderButton field="epsTTM" label="BPA (TTM)" title="Bénéfice par action sur 12 mois glissants" />
              </th>
              <th className="py-2.5 px-3 text-right font-medium">
                <HeaderButton field="gEffective" label="g retenu" title="Croissance annuelle estimée sur 5 ans (plafonnée)" />
              </th>
              <th className="py-2.5 px-3 text-right font-medium">
                <HeaderButton field="intrinsicValue" label="Valeur centrale" />
              </th>
              <th className="py-2.5 px-3 text-right font-medium">
                <HeaderButton field="marginOfSafetyPct" label="Décote centrale" />
              </th>
              <th className="py-2.5 px-3 text-right font-medium">
                <HeaderButton field="conservativeMarginPct" label="Décote prudente" />
              </th>
              <th className="py-2.5 px-3 text-left font-medium">
                <HeaderButton field="recommendation" label="Recommandation" align="left" />
              </th>
              <th className="py-2.5 px-3 text-right font-medium">
                <HeaderButton
                  field="targetPrice20"
                  label="Cibles (-20 / -30 / -50 %)"
                  title="Prix d'achat cible pour 20%, 30% et 50% de marge de sécurité"
                />
              </th>
              <th className="py-2.5 px-3 text-right font-medium">
                <HeaderButton field="peRatio" label="PER" />
              </th>
              <th className="py-2.5 px-3 text-right font-medium">
                <HeaderButton field="debtToEquity" label="Dette/FP" />
              </th>
              <th className="py-2.5 px-3 text-right font-medium">
                <HeaderButton field="dividendYieldPct" label="Div." />
              </th>
              <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">
                Suivi
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
            {visibleStocks.map((stock) => {
              const { graham } = stock;
              const mos = graham.marginOfSafetyPct;
              const isWatched = Boolean(watchlistMap[stock.ticker]);

              const mosColorClass =
                graham.valuationStatus === 'undervalued'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : graham.valuationStatus === 'fair'
                    ? 'text-amber-600 dark:text-amber-400'
                    : graham.valuationStatus === 'overvalued'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-400';

              const statusLabel =
                graham.valuationStatus === 'undervalued'
                  ? 'Sous-évaluée'
                  : graham.valuationStatus === 'fair'
                    ? 'Juste prix'
                    : graham.valuationStatus === 'overvalued'
                      ? 'Surévaluée'
                      : 'Non calculable';

              const isCompared = comparedTickers.includes(stock.ticker);
              const compareDisabled = !isCompared && comparedTickers.length >= 3;

              return (
                <tr
                  key={stock.ticker}
                  onClick={() => onSelectStock(stock)}
                  className="hover:bg-slate-50 dark:hover:bg-[#172033] transition-colors cursor-pointer group"
                >
                  <td
                    className="py-2.5 pl-3 pr-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={isCompared}
                      disabled={compareDisabled}
                      onChange={() => onToggleCompare(stock.ticker)}
                      aria-label={`Comparer ${stock.ticker}`}
                      title={
                        compareDisabled
                          ? 'Maximum 3 valeurs pour la comparaison'
                          : 'Comparer cette valeur'
                      }
                      className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-40"
                    />
                  </td>
                  {/* Titre + métadonnées épurées sans capsules */}
                  <td className="py-2.5 px-3 min-w-[200px]">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono font-semibold text-slate-950 dark:text-slate-50">
                        {stock.ticker}
                      </span>
                      <span className="text-slate-700 dark:text-slate-300 truncate max-w-[160px]">
                        {stock.name}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{stock.sector}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{stock.exchange}</span>
                      {stock.peaEligible === true && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            Éligible PEA
                          </span>
                        </>
                      )}
                      {stock.market === 'EU' && stock.peaEligible === false && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="text-slate-400 dark:text-slate-500">
                            Hors PEA
                          </span>
                        </>
                      )}
                      {stock.quoteSource === 'Import local' && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400" title={stock.marketPriceAt}>Import</span>
                      )}
                      {stock.isLive && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="text-blue-600 dark:text-blue-400">Live</span>
                        </>
                      )}
                    </div>
                  </td>

                  {/* Cours */}
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatPrice(stock.price, stock.currency)}
                    </div>
                    <div
                      className={`font-mono text-[11px] tabular-nums ${
                        stock.dayChangePct >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatPct(stock.dayChangePct, true, 2)}
                    </div>
                  </td>

                  {/* BPA TTM */}
                  <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {formatPrice(stock.epsTTM, stock.currency)}
                  </td>

                  {/* g retenu */}
                  <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    <span>{formatPct(graham.gEffective, false, 1)}</span>
                    {(graham.gWasCapped || stock.customGrowthOverride !== undefined) && (
                      <span
                        title={
                          stock.customGrowthOverride !== undefined
                            ? 'Taux g personnalisé'
                            : 'Plafonné par sécurité'
                        }
                        className="ml-1 text-[10px] text-blue-600 dark:text-blue-400"
                      >
                        {stock.customGrowthOverride !== undefined ? 'éd.' : 'plaf.'}
                      </span>
                    )}
                  </td>

                  {/* Valeur Intrinsèque Graham (V) */}
                  <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                    {formatPrice(graham.intrinsicValue, stock.currency)}
                  </td>

                  {/* Marge de Sécurité */}
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className={`font-mono font-semibold tabular-nums ${mosColorClass}`}>
                      {formatPct(mos)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {graham.provisional ? 'Indicative' : statusLabel}
                    </div>
                  </td>

                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                    {formatPct(graham.conservativeMarginPct)}
                  </td>

                  {/* Recommandation Graham */}
                  <td className="py-2.5 px-3 text-left whitespace-nowrap">
                    <span
                      title={graham.recommendationReason}
                      className={`font-medium ${
                        graham.recommendation === 'STRONG_BUY'
                          ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                          : graham.recommendation === 'BUY'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : graham.recommendation === 'HOLD'
                              ? 'text-slate-700 dark:text-slate-300'
                              : graham.recommendation === 'RISKY'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {graham.recommendationLabel}
                    </span>
                  </td>

                  {/* Prix Cibles -20% / -30% / -50% */}
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatPrice(graham.targetPrice20, stock.currency)}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatPrice(graham.targetPrice30, stock.currency)} /{' '}
                      {formatPrice(graham.targetPrice50, stock.currency)}
                    </div>
                  </td>

                  {/* PER */}
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                      graham.passesPE
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {formatRatio(stock.peRatio, 1)}
                  </td>

                  {/* Dette / Fonds Propres */}
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                      graham.passesDebt
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {formatRatio(stock.debtToEquity, 2)}
                  </td>

                  {/* Dividende */}
                  <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {stock.dividendYieldPct > 0
                      ? formatPct(stock.dividendYieldPct, false, 2)
                      : '—'}
                  </td>

                  {/* Actions */}
                  <td
                    className="py-2.5 px-3 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onQuickWatchlist(stock)}
                        title={
                          isWatched
                            ? 'Configuré dans la Watchlist'
                            : 'Ajouter une alerte / Watchlist'
                        }
                        className={`p-1.5 rounded border transition-colors ${
                          isWatched
                            ? 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectStock(stock)}
                        title="Détail Graham & ajuster g"
                        className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {stocks.length > 50 && (
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E1420] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums">
              {startIndex + 1}–{Math.min(startIndex + effectiveSize, stocks.length)} sur{' '}
              {stocks.length} valeurs
            </span>
            <label className="inline-flex items-center gap-1.5">
              <span>Par page :</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value) as 50 | 100 | 0);
                  setPage(1);
                }}
                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 font-mono"
              >
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={0}>Tout</option>
              </select>
            </label>
          </div>

          {pageSize !== 0 && totalPages > 1 && (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Précédent</span>
              </button>
              <span className="px-2 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <span>Suivant</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
