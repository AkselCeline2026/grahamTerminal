import { useEffect } from 'react';
import { Check, Scale, Trash2, X } from 'lucide-react';
import { EnrichedStock } from '../types/stock';
import { formatPct, formatPrice, formatRatio } from '../utils/formatters';

interface CompareDrawerProps {
  isOpen: boolean;
  stocks: EnrichedStock[];
  onClose: () => void;
  onRemoveTicker: (ticker: string) => void;
  onSelectStock: (stock: EnrichedStock) => void;
}

export function CompareDrawer({
  isOpen,
  stocks,
  onClose,
  onRemoveTicker,
  onSelectStock,
}: CompareDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || stocks.length === 0) return null;

  const maxMos = Math.max(
    ...stocks.map((s) => s.graham.marginOfSafetyPct ?? -Infinity)
  );
  const validPEs = stocks.map((s) => (s.peRatio > 0 ? s.peRatio : Infinity));
  const minPE = Math.min(...validPEs);
  const minDebt = Math.min(...stocks.map((s) => s.debtToEquity));
  const maxDiv = Math.max(...stocks.map((s) => s.dividendYieldPct));
  const maxDefScore = Math.max(...stocks.map((s) => s.graham.defensiveScore));

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Comparateur de décision Graham"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[90vh] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] shadow-xl overflow-hidden flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Scale className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                Comparateur de décision ({stocks.length} / 3 valeurs)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Les meilleurs ratios sur chaque critère sont mis en évidence en vert.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le comparateur"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-auto p-6">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="py-2.5 pr-4 font-medium text-slate-500 dark:text-slate-400 w-44">
                  Critère d&apos;aide à la décision
                </th>
                {stocks.map((st) => (
                  <th key={st.ticker} className="py-2.5 px-3 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectStock(st);
                        }}
                        className="text-left group"
                      >
                        <div className="font-mono font-bold text-sm text-slate-950 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400">
                          {st.ticker}
                        </div>
                        <div className="font-normal text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                          {st.name}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveTicker(st.ticker)}
                        aria-label={`Retirer ${st.ticker} du comparateur`}
                        className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              <tr>
                <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                  Recommandation Graham
                </td>
                {stocks.map((st) => (
                  <td key={st.ticker} className="py-2.5 px-3 font-medium">
                    <span
                      className={
                        st.graham.recommendation === 'STRONG_BUY'
                          ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                          : st.graham.recommendation === 'BUY'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : st.graham.recommendation === 'HOLD'
                              ? 'text-slate-700 dark:text-slate-300'
                              : st.graham.recommendation === 'RISKY'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                      }
                    >
                      {st.graham.recommendationLabel}
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                  Cours actuel
                </td>
                {stocks.map((st) => (
                  <td
                    key={st.ticker}
                    className="py-2.5 px-3 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  >
                    {formatPrice(st.price, st.currency)}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                  Valeur Graham (V)
                </td>
                {stocks.map((st) => (
                  <td
                    key={st.ticker}
                    className="py-2.5 px-3 font-mono tabular-nums font-medium text-blue-600 dark:text-blue-400"
                  >
                    {formatPrice(st.graham.intrinsicValue, st.currency)}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                  Marge de sécurité
                </td>
                {stocks.map((st) => {
                  const mos = st.graham.marginOfSafetyPct;
                  const isBest = mos !== null && mos === maxMos && stocks.length > 1;
                  return (
                    <td
                      key={st.ticker}
                      className={`py-2.5 px-3 font-mono tabular-nums font-semibold ${
                        isBest
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : mos !== null && mos >= 20
                            ? 'text-emerald-600/80 dark:text-emerald-400/80'
                            : mos !== null && mos >= 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatPct(mos)}
                      {isBest && (
                        <Check className="inline w-3.5 h-3.5 ml-1" aria-hidden="true" />
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <th scope="row" className="px-3 py-2.5 text-left text-xs font-medium text-slate-600 dark:text-slate-400">
                  Décote prudente
                </th>
                {stocks.map((stock) => (
                  <td key={stock.ticker} className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {formatPct(stock.graham.conservativeMarginPct)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                  Prix cible (-20 %)
                </td>
                {stocks.map((st) => (
                  <td
                    key={st.ticker}
                    className="py-2.5 px-3 font-mono tabular-nums text-slate-800 dark:text-slate-200"
                  >
                    {formatPrice(st.graham.targetPrice20, st.currency)}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                  Croissance retenue (g) / implicite
                </td>
                {stocks.map((st) => (
                  <td
                    key={st.ticker}
                    className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300"
                  >
                    {formatPct(st.graham.gEffective, false, 1)} /{' '}
                    <span
                      className={
                        st.graham.impliedGrowthPct !== null &&
                        st.graham.impliedGrowthPct <= st.graham.gEffective
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }
                    >
                      {formatPct(st.graham.impliedGrowthPct, false, 1)}
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                  PER (cible &lt; 15)
                </td>
                {stocks.map((st) => {
                  const isBest =
                    st.peRatio > 0 && st.peRatio === minPE && stocks.length > 1;
                  return (
                    <td
                      key={st.ticker}
                      className={`py-2.5 px-3 font-mono tabular-nums ${
                        isBest
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {formatRatio(st.peRatio, 1)}
                      {isBest && (
                        <Check className="inline w-3.5 h-3.5 ml-1" aria-hidden="true" />
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                  Dette / Fonds propres (&lt; 1)
                </td>
                {stocks.map((st) => {
                  const isBest = st.debtToEquity === minDebt && stocks.length > 1;
                  return (
                    <td
                      key={st.ticker}
                      className={`py-2.5 px-3 font-mono tabular-nums ${
                        isBest
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {formatRatio(st.debtToEquity, 2)}
                      {isBest && (
                        <Check className="inline w-3.5 h-3.5 ml-1" aria-hidden="true" />
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                  Rendement dividende
                </td>
                {stocks.map((st) => {
                  const isBest =
                    st.dividendYieldPct > 0 &&
                    st.dividendYieldPct === maxDiv &&
                    stocks.length > 1;
                  return (
                    <td
                      key={st.ticker}
                      className={`py-2.5 px-3 font-mono tabular-nums ${
                        isBest
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {st.dividendYieldPct > 0
                        ? formatPct(st.dividendYieldPct, false, 2)
                        : '—'}
                      {isBest && (
                        <Check className="inline w-3.5 h-3.5 ml-1" aria-hidden="true" />
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                  Score défensif Graham
                </td>
                {stocks.map((st) => {
                  const isBest =
                    st.graham.defensiveScore === maxDefScore && stocks.length > 1;
                  return (
                    <td
                      key={st.ticker}
                      className={`py-2.5 px-3 font-mono tabular-nums ${
                        isBest
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {st.graham.defensiveScore} / 3
                    </td>
                  );
                })}
              </tr>

              {stocks.some((s) => s.market === 'EU') && (
                <tr>
                  <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">
                    Éligibilité PEA
                  </td>
                  {stocks.map((st) => (
                    <td key={st.ticker} className="py-2.5 px-3 font-medium">
                      {st.peaEligible ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Éligible PEA
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">
                          Non éligible
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
