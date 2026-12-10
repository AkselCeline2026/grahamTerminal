import { useState } from 'react';
import { BellRing, Eye, EyeOff, KeyRound, RotateCcw, Save } from 'lucide-react';
import { GrahamSettings, RefreshIntervalOption } from '../types/stock';

interface SettingsViewProps {
  settings: GrahamSettings;
  onSaveSettings: (next: GrahamSettings) => void;
  onResetLocalAdjustments: () => void;
  onImportMarket: (file: File) => Promise<number>;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onResetLocalAdjustments,
  onImportMarket,
  isDark,
  onToggleTheme,
}: SettingsViewProps) {
  const [importStatus, setImportStatus] = useState<{ message: string; error: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState(settings.fmpApiKey);
  const [twelveKeyInput, setTwelveKeyInput] = useState(settings.twelveApiKey);
  const [rememberKeys, setRememberKeys] = useState(settings.rememberMarketKeys);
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
      twelveApiKey: twelveKeyInput.trim(),
      rememberMarketKeys: rememberKeys,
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

  const downloadTemplate = () => {
    const template = [{
      ticker: 'ADBE',
      currency: 'USD',
      price: null,
      quoteDate: 'AAAA-MM-JJ',
      financialHistory: {
        checkedAt: 'AAAA-MM-JJ',
        ttmPeriodEnd: 'AAAA-MM-JJ',
        reference: '',
        trailingEps: null,
        operatingCashFlowTTM: null,
        netDebtToEbitda: null,
        periods: Array.from({ length: 3 }, () => ({ date: 'AAAA-MM-JJ', dilutedEps: null, freeCashFlow: null })),
      },
    }];
    const url = URL.createObjectURL(new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'modele-donnees-graham.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const count = await onImportMarket(file);
      setImportStatus({ message: `${count} titre(s) importé(s) sur cet appareil.`, error: false });
    } catch (reason) {
      setImportStatus({ message: reason instanceof Error ? reason.message : 'Import impossible.', error: true });
    } finally {
      input.value = '';
      setImporting(false);
    }
  };

  return (
    <section className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
          Données et préférences
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Choisis comment alimenter le screener et régler les alertes sur cet appareil.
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
              Les cours et fondamentaux FMP accessibles dépendent de ton offre. Si les cours groupés sont exclus, l’application essaie jusqu’à huit titres individuellement.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              aria-label="Clé API FMP"
              autoComplete="off"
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
            <span>{savedFeedback ? 'Enregistré' : 'Enregistrer les clés'}</span>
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

        <div>
          <label htmlFor="twelve-key" className="block text-sm font-semibold">Clé API Twelve Data · cours US</label>
          <p className="my-1 text-xs text-slate-600 dark:text-slate-400">
            Le mode gratuit actualise jusqu’à huit titres US par action, en donnant la priorité à ta recherche et à ta liste de suivi. Une minute sépare les actualisations.
            <a href="https://twelvedata.com/pricing" target="_blank" rel="noreferrer" className="ml-1 underline">Offre gratuite pour usage personnel</a>
          </p>
          <input id="twelve-key" type={showKey ? 'text' : 'password'} autoComplete="off" value={twelveKeyInput}
            onChange={(e) => setTwelveKeyInput(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B0F17]" />
        </div>

        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" className="mt-0.5" checked={rememberKeys} onChange={(e) => setRememberKeys(e.target.checked)} />
          <span>Mémoriser les clés sur cet appareil après enregistrement. Laisse l’option désactivée sur un appareil partagé.</span>
        </label>
        {settings.twelveApiKey && (
          <button type="button" className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400" onClick={() => {
            setTwelveKeyInput('');
            onSaveSettings({ ...settings, twelveApiKey: '' });
          }}>Effacer la clé Twelve Data</button>
        )}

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
            <li>Vérifie que ton offre couvre les cours groupés et les états financiers des marchés souhaités.</li>
            <li>Copiez la clé affichée dans votre tableau de bord FMP (section Dashboard) et collez-la ci-dessus.</li>
          </ol>
          <p className="pt-0.5 text-slate-500 dark:text-slate-400">
            L’import local reste disponible quand une donnée manque ou que FMP refuse la requête.
          </p>
        </div>
      </form>

      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]" aria-labelledby="market-import">
        <h2 id="market-import" className="text-sm font-semibold">Importer des cours et des fondamentaux</h2>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Charge un fichier JSON rempli à partir de tes sources. Les données restent dans ce navigateur. Renseigne la date de clôture des douze mois analysés pour rendre un signal d’achat possible. Pour importer uniquement des cours, retire le champ <code>financialHistory</code> du modèle.
        </p>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button type="button" className="font-semibold text-blue-700 hover:underline dark:text-blue-400" onClick={downloadTemplate}>Télécharger le modèle JSON</button>
          <label>
            <span className="sr-only">Choisir un fichier JSON de données</span>
            <input type="file" accept=".json,application/json" disabled={importing} onChange={(e) => void handleImportFile(e.currentTarget)} className="max-w-full" />
          </label>
        </div>
        {importStatus && <p role={importStatus.error ? 'alert' : 'status'} className={importStatus.error ? 'text-sm text-red-700 dark:text-red-400' : 'text-sm text-emerald-700 dark:text-emerald-400'}>{importStatus.message}</p>}
      </section>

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
