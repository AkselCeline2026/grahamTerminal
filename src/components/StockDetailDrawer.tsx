import { useEffect, useState } from 'react';
import { BellPlus, Calculator, Check, RefreshCw, RotateCcw, X } from 'lucide-react';
import {
  AlertConditionType,
  EnrichedStock,
  WatchlistItem,
} from '../types/stock';
import { formatPct, formatPrice, formatRatio } from '../utils/formatters';
import { computeIntrinsicAt } from '../utils/graham';

interface StockDetailDrawerProps {
  stock: EnrichedStock | null;
  aaaBondYieldPct: number;
  hasApiKey: boolean;
  onOpenDataSettings: () => void;
  maxGrowthCapPct: number;
  watchlistItem?: WatchlistItem;
  onClose: () => void;
  onChangeCustomGrowth: (ticker: string, growth: number | undefined) => void;
  onUpsertWatchlist: (item: WatchlistItem) => void;
  onRemoveWatchlist: (ticker: string) => void;
  onRefreshSingleFundamentals: (ticker: string) => Promise<void>;
}

export function StockDetailDrawer({
  stock,
  aaaBondYieldPct,
  hasApiKey,
  onOpenDataSettings,
  maxGrowthCapPct,
  watchlistItem,
  onClose,
  onChangeCustomGrowth,
  onUpsertWatchlist,
  onRemoveWatchlist,
  onRefreshSingleFundamentals,
}: StockDetailDrawerProps) {
  const [conditionType, setConditionType] = useState<AlertConditionType>(
    watchlistItem?.conditionType ?? 'MIN_MOS'
  );
  const [thresholdInput, setThresholdInput] = useState<string>(
    watchlistItem ? String(watchlistItem.thresholdValue) : '20'
  );
  const [loadingFundamentals, setLoadingFundamentals] = useState(false);
  const [portfolioCapital, setPortfolioCapital] = useState<string>('10000');
  const [allocationPct, setAllocationPct] = useState<string>('5');
  const [entryMode, setEntryMode] = useState<'CURRENT' | 'TARGET_20' | 'TARGET_30'>('CURRENT');

  useEffect(() => {
    if (!stock) return;
    setConditionType(watchlistItem?.conditionType ?? 'MIN_MOS');
    if (watchlistItem) {
      setThresholdInput(String(watchlistItem.thresholdValue));
    } else {
      setThresholdInput('20');
    }
  }, [stock?.ticker, watchlistItem]);

  useEffect(() => {
    if (!stock) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stock, onClose]);

  if (!stock) return null;

  const { graham } = stock;
  const activeGrowthInput = stock.customGrowthOverride ?? stock.growth5yPct;

  const handleSaveAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(thresholdInput);
    if (Number.isNaN(val)) return;
    onUpsertWatchlist({
      ticker: stock.ticker,
      conditionType,
      thresholdValue: val,
      enabled: true,
      createdAt: watchlistItem?.createdAt ?? new Date().toISOString(),
    });
  };

  const handleFetchFundamentals = async () => {
    setLoadingFundamentals(true);
    try {
      await onRefreshSingleFundamentals(stock.ticker);
    } finally {
      setLoadingFundamentals(false);
    }
  };

  const mosColor =
    graham.valuationStatus === 'undervalued'
      ? 'text-emerald-600 dark:text-emerald-400'
      : graham.valuationStatus === 'fair'
        ? 'text-amber-600 dark:text-amber-400'
        : graham.valuationStatus === 'overvalued'
          ? 'text-red-600 dark:text-red-400'
          : 'text-slate-400';

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Analyse Benjamin Graham pour ${stock.name}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg h-full bg-white dark:bg-[#0E131D] border-l border-slate-200 dark:border-slate-800 overflow-y-auto flex flex-col"
      >
        {/* En-tête du panneau */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 sticky top-0 bg-white dark:bg-[#0E131D] z-10">
          <div>
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-mono text-lg font-bold text-slate-950 dark:text-white">
                {stock.ticker}
              </h2>
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {stock.name}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {stock.exchange} · {stock.sector} · {stock.currency}
              {stock.peaEligible === true && (
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {' '}· Éligible PEA
                </span>
              )}
              {stock.market === 'EU' && stock.peaEligible === false && (
                <span> · Hors PEA (Royaume-Uni)</span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau d'analyse"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-6 text-xs">
          {/* Verdict & Recommandation Graham */}
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Recommandation Graham
              </span>
              <span
                className={`text-xs font-semibold ${
                  graham.recommendation === 'STRONG_BUY'
                    ? 'text-emerald-700 dark:text-emerald-400'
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
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {graham.recommendationReason}
            </p>
          </div>

          {/* Synthèse Valorisation */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Cours actuel
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-slate-950 dark:text-slate-50 tabular-nums">
                {formatPrice(stock.price, stock.currency)}
              </div>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Valeur centrale
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                {formatPrice(graham.intrinsicValue, stock.currency)}
              </div>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Décote centrale
              </div>
              <div className={`mt-1 font-mono text-base font-semibold tabular-nums ${mosColor}`}>
                {formatPct(graham.marginOfSafetyPct)}
              </div>
            </div>
          </div>

          <section className="space-y-3 rounded-lg border border-slate-200 p-4 text-xs dark:border-slate-800">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">Scénario prudent</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ['Valeur prudente', formatPrice(graham.conservativeValue, stock.currency)],
                ['Décote prudente', formatPct(graham.conservativeMarginPct)],
                ['Seuil « Fortement acheter »', formatPrice(graham.strongBuyPrice, stock.currency)],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="text-slate-600 dark:text-slate-400">{label}</div>
                  <div className="mt-1 font-mono font-semibold text-slate-950 dark:text-slate-50">{value}</div>
                </div>
              ))}
            </div>
            {graham.valuationEps !== null && (
              <p className="text-slate-600 dark:text-slate-300">
                Croissance nulle et taux AAA majoré de 0,5 point. Avec l’historique disponible, le BPA retenu est le plus faible entre le BPA TTM et la médiane des trois exercices.
                {graham.provisional && ' Le scénario central reste indicatif tant que les données ne sont pas vérifiées.'}
              </p>
            )}
            {graham.qualityReasons.length > 0 && (
              <ul className="list-disc space-y-1 pl-4 text-slate-700 dark:text-slate-300">
                {graham.qualityReasons.map((reason) => <li key={reason}>{reason}</li>)}
              </ul>
            )}
            {stock.financialHistory?.reference && <p className="text-slate-600 dark:text-slate-300">Référence saisie · {stock.financialHistory.reference}</p>}
            {stock.financialHistory && (
              <dl className="grid gap-2 text-slate-600 sm:grid-cols-2 dark:text-slate-300">
                <div>
                  <dt>Clôture des fondamentaux sur douze mois</dt>
                  <dd>{stock.financialHistory.ttmPeriodEnd ?? 'Date inconnue'}</dd>
                </div>
                <div>
                  <dt>BPA des exercices disponibles · {stock.financialHistory.source}</dt>
                  <dd className="font-mono">
                    {stock.financialHistory.periods.map(({ date, dilutedEps }) =>
                      `${date.slice(0, 7)} · ${formatPrice(dilutedEps, stock.currency)}`
                    ).join(' / ') || 'Indisponible'}
                  </dd>
                </div>
                <div>
                  <dt>Dette nette / EBITDA</dt>
                  <dd className="font-mono">
                    {stock.financialHistory.netDebtToEbitda === null
                      ? 'Indisponible'
                      : `${stock.financialHistory.netDebtToEbitda.toFixed(2)}×`}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {/* Détail formule et édition personnalisée de g */}
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Décomposition de la formule révisée
              </h3>
              <button
                type="button"
                onClick={hasApiKey ? handleFetchFundamentals : onOpenDataSettings}
                disabled={loadingFundamentals}
                className="inline-flex items-center gap-1.5 text-[11px] text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${loadingFundamentals ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {loadingFundamentals ? 'Vérification en cours…' : hasApiKey ? 'Actualiser les fondamentaux' : 'Configurer les données'}
                </span>
              </button>
            </div>

            <div className="p-3 rounded bg-slate-50 dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
              V = ({formatPrice(graham.valuationEps, stock.currency)} × (8,5 + 2 ×{' '}
              {graham.gEffective.toFixed(1).replace('.', ',')}) × 4,4) /{' '}
              {aaaBondYieldPct.toFixed(2).replace('.', ',')} ={' '}
              <span className="font-semibold text-slate-950 dark:text-white">
                {formatPrice(graham.intrinsicValue, stock.currency)}
              </span>
            </div>

            {/* Curseur croissance g modifiable par l'utilisateur */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="custom-g-slider"
                  className="text-slate-700 dark:text-slate-300 font-medium"
                >
                  Hypothèse de croissance (g)
                </label>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {activeGrowthInput.toFixed(1).replace('.', ',')} %
                  </span>
                  {graham.gWasCapped && (
                    <span className="text-[11px] text-amber-600 dark:text-amber-400">
                      (retenu : {graham.gEffective.toFixed(1)} %)
                    </span>
                  )}
                  {stock.customGrowthOverride !== undefined && (
                    <button
                      type="button"
                      onClick={() => onChangeCustomGrowth(stock.ticker, undefined)}
                      title="Rétablir la croissance par défaut"
                      className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Défaut</span>
                    </button>
                  )}
                </div>
              </div>

              <input
                id="custom-g-slider"
                type="range"
                min="0"
                max={maxGrowthCapPct}
                step="0.5"
                value={activeGrowthInput}
                onChange={(e) =>
                  onChangeCustomGrowth(stock.ticker, parseFloat(e.target.value))
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Le scénario central retient au plus {maxGrowthCapPct} % et la croissance constatée. Le scénario prudent utilise 0 %.
              </p>

              {/* Croissance implicite du marché vs estimation */}
              {graham.impliedGrowthPct !== null && (
                <div className="p-2.5 rounded bg-slate-50 dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400">
                    Croissance déjà intégrée dans le cours (g implicite) :
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      graham.impliedGrowthPct <= graham.gEffective
                        ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {formatPct(graham.impliedGrowthPct, false, 1)}
                    <span className="ml-1 font-sans font-normal text-slate-500 dark:text-slate-400">
                      (vs {graham.gEffective.toFixed(1).replace('.', ',')} % retenu)
                    </span>
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Jauge visuelle Cours actuel vs Valeur Intrinsèque */}
          {graham.intrinsicValue !== null && graham.intrinsicValue > 0 && (
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Positionnement du cours face à la valeur Graham
                </h3>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Ratio P/V : {((stock.price / graham.intrinsicValue) * 100).toFixed(0)} %
                </span>
              </div>
              {(() => {
                const maxScale = Math.max(graham.intrinsicValue * 1.35, stock.price * 1.05);
                const toPct = (v: number) => Math.max(0, Math.min(100, (v / maxScale) * 100));
                const pricePos = toPct(stock.price);
                const vPos = toPct(graham.intrinsicValue);
                const t20Pos = toPct(graham.targetPrice20 ?? 0);
                const t30Pos = toPct(graham.targetPrice30 ?? 0);
                return (
                  <div className="space-y-2">
                    <div className="relative h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="absolute inset-y-0 left-0 bg-emerald-500/25"
                        style={{ width: `${t20Pos}%` }}
                      />
                      <div
                        className="absolute inset-y-0 bg-amber-500/20"
                        style={{ left: `${t20Pos}%`, width: `${Math.max(0, vPos - t20Pos)}%` }}
                      />
                      <div
                        className="absolute inset-y-0 w-0.5 bg-blue-600 dark:bg-blue-400"
                        style={{ left: `${vPos}%` }}
                        title="Valeur intrinsèque (100% V)"
                      />
                      <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-slate-950 dark:bg-white border-2 border-white dark:border-slate-900 shadow"
                        style={{ left: `${pricePos}%` }}
                        title="Cours actuel"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>0</span>
                      <span style={{ marginLeft: `${Math.max(0, t30Pos - 10)}%` }}>-30 %</span>
                      <span>-20 %</span>
                      <span className="text-blue-600 dark:text-blue-400 font-semibold">V (100 %)</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Paliers d'achat cibles (-20%, -30%, -50%) */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Prix cibles d&apos;achat selon la marge de sécurité
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'Marge 20 %', price: graham.targetPrice20, ratio: 0.8 },
                { label: 'Marge 30 %', price: graham.targetPrice30, ratio: 0.7 },
                { label: 'Marge 50 %', price: graham.targetPrice50, ratio: 0.5 },
              ].map((tier) => {
                const reached =
                  tier.price !== null && stock.price <= tier.price;
                return (
                  <div
                    key={tier.label}
                    className={`p-3 rounded-lg border ${
                      reached
                        ? 'border-emerald-500/40 bg-emerald-500/5'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827]'
                    }`}
                  >
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tier.label}
                    </div>
                    <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatPrice(tier.price, stock.currency)}
                    </div>
                    <div
                      className={`mt-1 text-[11px] font-medium ${
                        reached
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {reached ? 'Sous le prix cible' : 'Au-dessus cible'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Test de résistance : Matrice de sensibilité g × Y */}
          {stock.epsTTM > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Test de résistance (Marge de sécurité selon g et taux AAA)
              </h3>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                <table className="w-full text-center border-collapse text-[11px] font-mono tabular-nums">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 px-2 text-left font-sans font-medium">
                        g \ Taux Y
                      </th>
                      {[-0.5, 0, 0.5].map((dy) => {
                        const yVal = Math.max(0.5, aaaBondYieldPct + dy);
                        return (
                          <th key={dy} className="py-2 px-2 font-medium">
                            {yVal.toFixed(1).replace('.', ',')} %
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {[-2, 0, 2].map((dg) => {
                      const gVal = Math.max(0, graham.gEffective + dg);
                      return (
                        <tr key={dg}>
                          <td className="py-2 px-2 text-left bg-slate-50/50 dark:bg-[#111827]/50 text-slate-600 dark:text-slate-400 font-medium">
                            g = {gVal.toFixed(1).replace('.', ',')} %
                          </td>
                          {[-0.5, 0, 0.5].map((dy) => {
                            const yVal = Math.max(0.5, aaaBondYieldPct + dy);
                            const vCell = graham.valuationEps === null ? null : computeIntrinsicAt(graham.valuationEps, gVal, yVal);
                            const mosCell =
                              vCell && vCell > 0
                                ? ((vCell - stock.price) / vCell) * 100
                                : null;
                            const isBase = dg === 0 && dy === 0;
                            return (
                              <td
                                key={dy}
                                className={`py-2 px-2 ${
                                  isBase ? 'font-bold bg-blue-50/70 dark:bg-blue-950/30' : ''
                                } ${
                                  mosCell !== null && mosCell >= 20
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : mosCell !== null && mosCell >= 0
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {formatPct(mosCell, true, 1)}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Critères défensifs de Graham */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Ratios de repérage ({graham.defensiveScore} / 3)
            </h3>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
              {[
                {
                  label: 'PER inférieur à 15',
                  value: formatRatio(stock.peRatio, 2),
                  ok: graham.passesPE,
                },
                {
                  label: 'Ratio Dette / Fonds propres < 1',
                  value: formatRatio(stock.debtToEquity, 2),
                  ok: graham.passesDebt,
                },
                {
                  label: 'Dividende versé aux actionnaires',
                  value:
                    stock.dividendYieldPct > 0
                      ? formatPct(stock.dividendYieldPct, false, 2)
                      : 'Aucun',
                  ok: graham.paysDividend,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="px-3.5 py-2.5 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <span
                      className={`inline-flex items-center justify-center w-4 h-4 rounded-full ${
                        row.ok
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                      }`}
                    >
                      {row.ok ? <Check className="w-2.5 h-2.5" /> : <X className="w-2.5 h-2.5" />}
                    </span>
                    <span>{row.label}</span>
                  </div>
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Simulateur de taille de position */}
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Calculator className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Simulateur de taille de position</span>
            </h3>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Capital ({stock.currency})
                </label>
                <input
                  type="number"
                  min="100"
                  step="100"
                  value={portfolioCapital}
                  onChange={(e) => setPortfolioCapital(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Poids max (%)
                </label>
                <input
                  type="number"
                  min="0.5"
                  max="100"
                  step="0.5"
                  value={allocationPct}
                  onChange={(e) => setAllocationPct(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Prix d&apos;entrée
                </label>
                <select
                  value={entryMode}
                  onChange={(e) =>
                    setEntryMode(e.target.value as 'CURRENT' | 'TARGET_20' | 'TARGET_30')
                  }
                  className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
                >
                  <option value="CURRENT">Cours actuel</option>
                  <option value="TARGET_20">Cible -20 %</option>
                  <option value="TARGET_30">Cible -30 %</option>
                </select>
              </div>
            </div>

            {(() => {
              const cap = Math.max(0, parseFloat(portfolioCapital) || 0);
              const pct = Math.max(0, Math.min(100, parseFloat(allocationPct) || 0));
              const budget = cap * (pct / 100);
              const entryPrice =
                entryMode === 'TARGET_20'
                  ? (graham.targetPrice20 ?? stock.price)
                  : entryMode === 'TARGET_30'
                    ? (graham.targetPrice30 ?? stock.price)
                    : stock.price;
              const shares = entryPrice > 0 ? Math.floor(budget / entryPrice) : 0;
              const orderTotal = shares * entryPrice;

              return (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Prix retenu</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatPrice(entryPrice, stock.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Titres conseillés</div>
                    <div className="font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                      {shares} action{shares > 1 ? 's' : ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Montant engagé</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatPrice(orderTotal, stock.currency)}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Configuration d'alerte Watchlist directe */}
          <form
            onSubmit={handleSaveAlert}
            className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Alerte Watchlist sur {stock.ticker}
              </h3>
              {watchlistItem && (
                <button
                  type="button"
                  onClick={() => onRemoveWatchlist(stock.ticker)}
                  className="text-[11px] text-red-600 dark:text-red-400 hover:underline"
                >
                  Supprimer l&apos;alerte
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                aria-label="Type de seuil d'alerte"
                value={conditionType}
                onChange={(e) => {
                  const next = e.target.value as AlertConditionType;
                  setConditionType(next);
                  if (next === 'MIN_MOS') {
                    setThresholdInput('20');
                  } else {
                    const target = graham.targetPrice20 ?? stock.price * 0.9;
                    setThresholdInput(String(Number(target.toFixed(2))));
                  }
                }}
                className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
              >
                <option value="MIN_MOS">Marge de sécurité ≥ (%)</option>
                <option value="TARGET_PRICE">
                  Prix actuel ≤ ({stock.currency})
                </option>
              </select>

              <input
                type="number"
                step="any"
                aria-label="Valeur seuil de l'alerte"
                value={thresholdInput}
                onChange={(e) => setThresholdInput(e.target.value)}
                className="px-2.5 py-2 font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              <BellPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {watchlistItem
                  ? "Mettre à jour l'alerte Watchlist"
                  : 'Ajouter à la Watchlist avec alerte'}
              </span>
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
