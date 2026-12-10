import { useState } from 'react';
import { BellPlus, Pause, Play, Trash2 } from 'lucide-react';
import {
  AlertConditionType,
  EnrichedStock,
  WatchlistItem,
} from '../types/stock';
import { formatPct, formatPrice } from '../utils/formatters';

interface WatchlistViewProps {
  allStocks: EnrichedStock[];
  watchlist: WatchlistItem[];
  onUpsertWatchlist: (item: WatchlistItem) => void;
  onRemoveWatchlist: (ticker: string) => void;
  onSelectStock: (stock: EnrichedStock) => void;
  onGoToScreener: () => void;
}

export function WatchlistView({
  allStocks,
  watchlist,
  onUpsertWatchlist,
  onRemoveWatchlist,
  onSelectStock,
  onGoToScreener,
}: WatchlistViewProps) {
  const availableToAdd = allStocks.filter(
    (s) => !watchlist.some((w) => w.ticker === s.ticker)
  );

  const [selectedTicker, setSelectedTicker] = useState<string>(
    availableToAdd[0]?.ticker ?? ''
  );
  const [conditionType, setConditionType] =
    useState<AlertConditionType>('MIN_MOS');
  const [thresholdInput, setThresholdInput] = useState<string>('20');

  const stockMap = new Map(allStocks.map((s) => [s.ticker, s]));

  const handleTickerChange = (ticker: string) => {
    setSelectedTicker(ticker);
    const st = stockMap.get(ticker);
    if (st && conditionType === 'TARGET_PRICE') {
      const defaultTarget =
        st.graham.targetPrice20 ?? Number((st.price * 0.9).toFixed(2));
      setThresholdInput(String(Number(defaultTarget.toFixed(2))));
    }
  };

  const handleConditionChange = (next: AlertConditionType) => {
    setConditionType(next);
    if (next === 'MIN_MOS') {
      setThresholdInput('20');
    } else {
      const st = stockMap.get(selectedTicker);
      const defaultTarget = st
        ? (st.graham.targetPrice20 ?? st.price * 0.9)
        : 100;
      setThresholdInput(String(Number(defaultTarget.toFixed(2))));
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ticker = selectedTicker || availableToAdd[0]?.ticker;
    const val = parseFloat(thresholdInput);
    if (!ticker || Number.isNaN(val)) return;

    onUpsertWatchlist({
      ticker,
      conditionType,
      thresholdValue: val,
      enabled: true,
      createdAt: new Date().toISOString(),
    });

    const nextAvailable = availableToAdd.filter((s) => s.ticker !== ticker);
    setSelectedTicker(nextAvailable[0]?.ticker ?? '');
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
            Watchlist &amp; Règles d&apos;alertes
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Surveillez vos valeurs cibles et déclenchez une alerte dès qu&apos;un prix ou une marge de sécurité est atteint.
          </p>
        </div>
      </div>

      {/* Formulaire d'ajout rapide */}
      {availableToAdd.length > 0 && (
        <form
          onSubmit={handleAddSubmit}
          className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col lg:flex-row lg:items-end gap-3"
        >
          <div className="flex-1 min-w-[200px]">
            <label
              htmlFor="wl-ticker"
              className="block text-xs text-slate-600 dark:text-slate-400 mb-1"
            >
              Action à surveiller
            </label>
            <select
              id="wl-ticker"
              value={selectedTicker || availableToAdd[0]?.ticker || ''}
              onChange={(e) => handleTickerChange(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {availableToAdd.map((s) => (
                <option key={s.ticker} value={s.ticker}>
                  {s.ticker} — {s.name} ({s.market})
                </option>
              ))}
            </select>
          </div>

          <div className="w-full lg:w-56">
            <label
              htmlFor="wl-condition"
              className="block text-xs text-slate-600 dark:text-slate-400 mb-1"
            >
              Condition d&apos;alerte
            </label>
            <select
              id="wl-condition"
              value={conditionType}
              onChange={(e) =>
                handleConditionChange(e.target.value as AlertConditionType)
              }
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="MIN_MOS">Marge de sécurité ≥ (%)</option>
              <option value="TARGET_PRICE">Prix actuel ≤ (cible)</option>
            </select>
          </div>

          <div className="w-full lg:w-40">
            <label
              htmlFor="wl-threshold"
              className="block text-xs text-slate-600 dark:text-slate-400 mb-1"
            >
              {conditionType === 'MIN_MOS' ? 'Seuil marge (%)' : 'Prix cible'}
            </label>
            <input
              id="wl-threshold"
              type="number"
              step="any"
              value={thresholdInput}
              onChange={(e) => setThresholdInput(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <BellPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ajouter à la Watchlist</span>
          </button>
        </form>
      )}

      {/* Liste Watchlist */}
      {watchlist.length === 0 ? (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-12 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Votre Watchlist est vide.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Ajoutez une action ci-dessus ou cliquez sur l&apos;icône cloche dans le Screener pour surveiller un seuil d&apos;achat.
          </p>
          <button
            type="button"
            onClick={onGoToScreener}
            className="mt-4 px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-colors"
          >
            Parcourir le Screener
          </button>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0E1420] text-[11px] text-slate-600 dark:text-slate-400">
                  <th className="py-2.5 px-4 font-medium">Titre</th>
                  <th className="py-2.5 px-3 text-right font-medium">Cours actuel</th>
                  <th className="py-2.5 px-3 text-right font-medium">Valeur Graham</th>
                  <th className="py-2.5 px-3 text-right font-medium">Marge actuelle</th>
                  <th className="py-2.5 px-3 font-medium">Règle d&apos;alerte</th>
                  <th className="py-2.5 px-3 text-right font-medium">Seuil</th>
                  <th className="py-2.5 px-3 font-medium">Statut</th>
                  <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {watchlist.map((item) => {
                  const stock = stockMap.get(item.ticker);
                  if (!stock) return null;

                  const mos = stock.graham.marginOfSafetyPct;
                  const isTriggeredNow =
                    item.enabled &&
                    (item.conditionType === 'MIN_MOS'
                      ? mos !== null && mos >= item.thresholdValue
                      : stock.price <= item.thresholdValue);

                  return (
                    <tr
                      key={item.ticker}
                      className="hover:bg-slate-50 dark:hover:bg-[#172033] transition-colors"
                    >
                      <td
                        className="py-3 px-4 cursor-pointer"
                        onClick={() => onSelectStock(stock)}
                      >
                        <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {stock.ticker}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {stock.name} · {stock.market}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatPrice(stock.price, stock.currency)}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatPrice(stock.graham.intrinsicValue, stock.currency)}
                      </td>

                      <td
                        className={`py-3 px-3 text-right font-mono font-semibold tabular-nums ${
                          mos !== null && mos >= 20
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : mos !== null && mos >= 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatPct(mos)}
                      </td>

                      <td className="py-3 px-3">
                        <select
                          aria-label={`Condition pour ${item.ticker}`}
                          value={item.conditionType}
                          onChange={(e) =>
                            onUpsertWatchlist({
                              ...item,
                              conditionType: e.target.value as AlertConditionType,
                            })
                          }
                          className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-800 dark:text-slate-200"
                        >
                          <option value="MIN_MOS">Marge de sécurité ≥</option>
                          <option value="TARGET_PRICE">Prix actuel ≤</option>
                        </select>
                      </td>

                      <td className="py-3 px-3 text-right">
                        <input
                          type="number"
                          step="any"
                          aria-label={`Seuil pour ${item.ticker}`}
                          value={item.thresholdValue}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!Number.isNaN(val)) {
                              onUpsertWatchlist({
                                ...item,
                                thresholdValue: val,
                              });
                            }
                          }}
                          className="w-24 px-2 py-1 text-right font-mono tabular-nums text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
                        />
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {!item.enabled ? (
                          <span className="text-slate-500 dark:text-slate-400">
                            En pause
                          </span>
                        ) : isTriggeredNow ? (
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            Seuil atteint
                          </span>
                        ) : (
                          <span className="text-slate-600 dark:text-slate-300">
                            Surveillance active
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onUpsertWatchlist({
                                ...item,
                                enabled: !item.enabled,
                              })
                            }
                            title={item.enabled ? 'Mettre en pause' : 'Activer'}
                            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {item.enabled ? (
                              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveWatchlist(item.ticker)}
                            title="Retirer de la Watchlist"
                            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
