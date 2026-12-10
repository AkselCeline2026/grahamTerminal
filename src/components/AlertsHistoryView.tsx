import { CheckCheck, ChevronRight, Trash2 } from 'lucide-react';
import { AlertEvent, EnrichedStock } from '../types/stock';
import { formatPct, formatPrice, formatTime } from '../utils/formatters';

interface AlertsHistoryViewProps {
  alerts: AlertEvent[];
  allStocks: EnrichedStock[];
  onSelectStock: (stock: EnrichedStock) => void;
  onMarkAlertRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearHistory: () => void;
  onGoToWatchlist: () => void;
}

export function AlertsHistoryView({
  alerts,
  allStocks,
  onSelectStock,
  onMarkAlertRead,
  onMarkAllRead,
  onClearHistory,
  onGoToWatchlist,
}: AlertsHistoryViewProps) {
  const unreadCount = alerts.filter((a) => !a.read).length;
  const stockMap = new Map(allStocks.map((s) => [s.ticker, s]));

  const handleOpenAlertDetail = (ev: AlertEvent) => {
    if (!ev.read) {
      onMarkAlertRead(ev.id);
    }
    const stock = stockMap.get(ev.ticker);
    if (stock) {
      onSelectStock(stock);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
            Journal historique des alertes
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cliquez sur une alerte pour ouvrir l&apos;analyse détaillée de l&apos;entreprise selon Benjamin Graham.
          </p>
        </div>

        {alerts.length > 0 && (
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tout marquer comme lu</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Effacer l&apos;historique</span>
            </button>
          </div>
        )}
      </div>

      {alerts.length === 0 ? (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-12 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Aucune alerte déclenchée pour le moment.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Configurez des seuils dans la Watchlist ; chaque actualisation (ou simulation démo) enregistrera ici les opportunités détectées.
          </p>
          <button
            type="button"
            onClick={onGoToWatchlist}
            className="mt-4 px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
          >
            Gérer la Watchlist
          </button>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          {alerts.map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => handleOpenAlertDetail(ev)}
              className={`w-full text-left px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-[#172033] transition-colors cursor-pointer group ${
                !ev.read ? 'bg-blue-500/[0.04]' : ''
              }`}
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {ev.ticker}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    {ev.name}
                  </span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {ev.market}
                  </span>
                  {!ev.read && (
                    <span className="font-medium text-amber-600 dark:text-amber-400">
                      Nouveau
                    </span>
                  )}
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  {ev.conditionType === 'MIN_MOS' ? (
                    <>
                      Marge de sécurité atteinte :{' '}
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatPct(ev.observedMosPct)}
                      </span>{' '}
                      (seuil ≥ {formatPct(ev.thresholdValue, false)})
                    </>
                  ) : (
                    <>
                      Prix cible atteint :{' '}
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatPrice(ev.observedPrice, ev.currency)}
                      </span>{' '}
                      (seuil ≤ {formatPrice(ev.thresholdValue, ev.currency)})
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {new Date(ev.triggeredAt).toLocaleDateString('fr-FR')} ·{' '}
                  {formatTime(ev.triggeredAt)}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400">
                  <span>Détails</span>
                  <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
