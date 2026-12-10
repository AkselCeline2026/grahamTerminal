import { RefreshCw } from 'lucide-react';

export type ActiveTabView = 'advisor' | 'screener' | 'watchlist' | 'alerts' | 'users' | 'settings';

interface TopBarProps {
  activeView: ActiveTabView;
  onSelectView: (view: ActiveTabView) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  unreadAlertsCount: number;
  watchlistCount: number;
}

export function TopBar({
  activeView,
  onSelectView,
  onRefresh,
  isRefreshing,
  unreadAlertsCount,
  watchlistCount,
}: TopBarProps) {
  const navItems: { id: ActiveTabView; label: string; count?: number; alertActive?: boolean }[] = [
    { id: 'advisor', label: 'Conseiller' },
    { id: 'screener', label: 'Screener' },
    { id: 'watchlist', label: 'Watchlist', count: watchlistCount },
    {
      id: 'alerts',
      label: 'Alertes',
      count: unreadAlertsCount,
      alertActive: unreadAlertsCount > 0,
    },
    { id: 'users', label: 'CMS Comptes' },
    { id: 'settings', label: 'Paramètres' },
  ];

  return (
    <header className="border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0E131D]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 min-h-14 flex flex-wrap items-center justify-between gap-x-4 sm:gap-x-8">
        {/* Zone 1 : Wordmark unique sur une ligne */}
        <button
          type="button"
          onClick={() => onSelectView('advisor')}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          Graham Terminal
        </button>

        {/* Zone 2 : Navigation principale concise sur une ligne */}
        <nav
          aria-label="Navigation principale"
          className="order-last sm:order-none w-full sm:w-auto flex flex-1 items-center gap-4 sm:gap-7 overflow-x-auto no-scrollbar"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isActive
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <span>{item.label}</span>
                  {item.id === 'watchlist' && typeof item.count === 'number' && item.count > 0 && (
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      ({item.count})
                    </span>
                  )}
                  {item.id === 'alerts' && item.alertActive && (
                    <span
                      aria-label={`${item.count} alerte(s) non lue(s)`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 animate-pulse tabular-nums"
                    >
                      {item.count}
                    </span>
                  )}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-blue-600 dark:bg-blue-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3 : Action primaire unique */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0E131D]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isRefreshing ? 'Actualisation...' : 'Actualiser les cours'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
