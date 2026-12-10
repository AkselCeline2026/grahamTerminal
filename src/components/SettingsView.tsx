import { useState } from 'react';
import { BellRing, Eye, EyeOff, KeyRound, RotateCcw, Save } from 'lucide-react';
import { GrahamSettings, RefreshIntervalOption } from '../types/stock';

interface SettingsViewProps {
  settings: GrahamSettings;
  onSaveSettings: (next: GrahamSettings) => void;
  onResetLocalAdjustments: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onResetLocalAdjustments,
  isDark,
  onToggleTheme,
}: SettingsViewProps) {
  const [apiKeyInput, setApiKeyInput] = useState(settings.fmpApiKey);
  const [showKey, setShowKey] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'Non supporté par ce navigateur';
    }
    return Notification.permission;
  });

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...settings,
      fmpApiKey: apiKeyInput.trim(),
    });
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus('Non supporté');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifStatus(perm);
      onSaveSettings({
        ...settings,
        browserNotificationsEnabled: perm === 'granted',
      });
    } catch {
      setNotifStatus('denied');
    }
  };

  return (
    <section className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
          Paramètres API &amp; Notifications
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Configurez votre clé Financial Modeling Prep (FMP), la fréquence d&apos;actualisation et les notifications navigateur. Toutes vos préférences restent stockées localement dans votre navigateur.
        </p>
      </div>

      {/* Bloc API Financial Modeling Prep */}
      <form
        onSubmit={handleSaveKey}
        className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Clé API Financial Modeling Prep (FMP)</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Avec une clé FMP, le marché américain interroge <code className="font-mono">/stable/batch-quote</code> en priorité. Les marchés européen et asiatique (ainsi que le secours sans clé) utilisent automatiquement le relais temps réel Yahoo Finance.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Saisissez votre clé API FMP..."
              className="w-full pr-10 pl-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Masquer la clé' : 'Afficher la clé'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{savedFeedback ? 'Enregistré' : 'Enregistrer la clé'}</span>
          </button>

          {settings.fmpApiKey && (
            <button
              type="button"
              onClick={() => {
                setApiKeyInput('');
                onSaveSettings({ ...settings, fmpApiKey: '' });
              }}
              className="px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Effacer la clé FMP
            </button>
          )}
        </div>

        <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
          <div className="font-medium text-slate-800 dark:text-slate-200">
            Où obtenir votre clé API Financial Modeling Prep ?
          </div>
          <ol className="list-decimal list-inside space-y-0.5">
            <li>
              Rendez-vous sur{' '}
              <a
                href="https://site.financialmodelingprep.com/developer/docs"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                financialmodelingprep.com/developer/docs
              </a>{' '}
              et cliquez sur <strong>Get my API KEY here</strong>.
            </li>
            <li>Créez un compte gratuit (plan Basic : 250 requêtes/jour sur le marché US).</li>
            <li>Copiez la clé affichée dans votre tableau de bord FMP (section Dashboard) et collez-la ci-dessus.</li>
          </ol>
          <p className="pt-0.5 text-slate-500 dark:text-slate-400">
            Les actions européennes et asiatiques conservent automatiquement leurs données de référence si votre plan FMP ne les couvre pas.
          </p>
        </div>
      </form>

      {/* Bloc Boucle Auto-Refresh & Notifications */}
      <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <BellRing className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>Surveillance temps réel &amp; Notifications</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label
              htmlFor="settings-interval"
              className="block text-slate-600 dark:text-slate-400 mb-1.5"
            >
              Fréquence de rafraîchissement automatique
            </label>
            <select
              id="settings-interval"
              value={settings.refreshInterval}
              onChange={(e) =>
                onSaveSettings({
                  ...settings,
                  refreshInterval: e.target.value as RefreshIntervalOption,
                })
              }
              className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
            >
              <option value="OFF">Désactivé (manuel uniquement)</option>
              <option value="1">Toutes les 1 minute</option>
              <option value="5">Toutes les 5 minutes</option>
              <option value="15">Toutes les 15 minutes</option>
            </select>
          </div>

          <div>
            <span className="block text-slate-600 dark:text-slate-400 mb-1.5">
              Notifications navigateur (Web Notifications API)
            </span>
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17]">
              <span className="text-slate-700 dark:text-slate-300">
                Statut :{' '}
                <span className="font-mono font-medium">
                  {notifStatus === 'granted'
                    ? 'Autorisées'
                    : notifStatus === 'denied'
                      ? 'Bloquées'
                      : 'Non activées'}
                </span>
              </span>
              <button
                type="button"
                onClick={handleRequestNotifications}
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium whitespace-nowrap"
              >
                {notifStatus === 'granted' ? 'Tester / Vérifier' : 'Activer'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bloc Apparence & Réinitialisation */}
      <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Apparence &amp; Ajustements locaux
          </h2>
          <p className="mt-0.5 text-slate-500 dark:text-slate-400">
            Basculez entre le thème clair et sombre ou réinitialisez vos taux de croissance personnalisés et relancez une synchronisation en direct.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
          >
            {isDark ? 'Passer en Mode Clair' : 'Passer en Mode Sombre'}
          </button>
          <button
            type="button"
            onClick={onResetLocalAdjustments}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Réinitialiser &amp; actualiser</span>
          </button>
        </div>
      </div>
    </section>
  );
}
