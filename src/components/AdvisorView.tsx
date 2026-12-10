import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, BarChart3, Wallet } from 'lucide-react';
import type { EnrichedStock } from '../types/stock';
import {
  cleanNumber,
  holdingValuationStatus,
  loadAdvisorState,
  portfolioExposure,
  shortlist,
  simulateAllocation,
  type AdvisorState,
  type Holding,
} from '../utils/advisor';
import { formatDateOnly, localToday, portfolioDate } from '../utils/dates';
import { PortfolioFiles } from './PortfolioFiles';
import { formatPct, formatPrice } from '../utils/formatters';

const panel = 'rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#111827]';
const field = 'mt-1 w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-950 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100';
const link = 'font-semibold text-blue-700 hover:underline dark:text-blue-400';
const muted = 'text-sm text-slate-600 dark:text-slate-300';
const accounts = { CTO: 'CTO · Trading 212', PEA: 'PEA · BoursoBank' } as const;

interface Props {
  stocks: EnrichedStock[];
  storageKey: string;
  onSelectStock: (stock: EnrichedStock) => void;
  onOpenScreener: () => void;
  onOpenSettings: () => void;
}

export function AdvisorView({ stocks, storageKey, onSelectStock, onOpenScreener, onOpenSettings }: Props) {
  const [state, setState] = useState(() => loadAdvisorState(storageKey));
  const [holdingTicker, setHoldingTicker] = useState('');
  const [holdingAccount, setHoldingAccount] = useState<Holding['account']>('CTO');
  const [holdingValue, setHoldingValue] = useState('');
  const [holdingDate, setHoldingDate] = useState(localToday);
  const [simulationTicker, setSimulationTicker] = useState('');
  const [profileRevision, setProfileRevision] = useState(0);
  const [savedError, setSavedError] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      setSavedError(false);
    } catch {
      setSavedError(true);
    }
  }, [state, storageKey]);

  const exposure = useMemo(() => portfolioExposure(state.holdings, stocks), [state.holdings, stocks]);
  const accountTotals = state.holdings.reduce((totals, holding) => {
    totals[holding.account] += holding.valueEur;
    return totals;
  }, { CTO: 0, PEA: 0 });
  const outdatedCount = state.holdings.filter((holding) => holdingValuationStatus(holding) !== 'recent').length;
  const candidates = useMemo(() => shortlist(stocks, state.account).slice(0, 6), [stocks, state.account]);
  const selectedStock = stocks.find((stock) => stock.ticker === simulationTicker.trim().toUpperCase());
  const scenario = selectedStock ? simulateAllocation(selectedStock, state, exposure) : null;

  function update<K extends keyof AdvisorState>(key: K, value: AdvisorState[K]) {
    setState((current) => ({ ...current, [key]: value }));
  }

  function saveHolding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ticker = holdingTicker.trim().toUpperCase();
    const valueEur = cleanNumber(Number(holdingValue), 0.01, 1e9, 0);
    const valuedOn = portfolioDate(holdingDate);
    if (!/^[A-Z0-9.^=-]{1,20}$/.test(ticker) || valueEur === 0 || !valuedOn) return;
    const holding = { ticker, account: holdingAccount, valueEur, valuedOn };
    setState((current) => {
      const index = current.holdings.findIndex((entry) => entry.ticker === ticker && entry.account === holdingAccount);
      return {
        ...current,
        holdings: index < 0 ? [...current.holdings, holding] : current.holdings.map((entry, i) => i === index ? { ...entry, ...holding } : entry),
      };
    });
    setHoldingTicker('');
    setHoldingValue('');
    setHoldingDate(localToday());
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Conseiller bourse</h1>
          <p className={muted}>Évalue une action selon sa valorisation, ton horizon et le poids qu’elle prendrait dans ton portefeuille.</p>
        </div>
        <button type="button" className={link} onClick={onOpenScreener}>Voir le screener <ArrowRight className="inline size-4" /></button>
      </header>

      {savedError && <p role="status" className="rounded-md bg-amber-100 p-3 text-sm text-amber-900">Le navigateur bloque la sauvegarde. Les saisies resteront disponibles pendant cette session.</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={panel} aria-labelledby="advisor-profile">
          <h2 id="advisor-profile" className="text-base font-semibold">Profil d’investissement</h2>
          <div key={profileRevision} className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <label>
              Horizon
              <select className={field} value={state.horizon} onChange={(e) => update('horizon', e.target.value as AdvisorState['horizon'])}>
                <option value="UNDER_3">1 à 3 ans</option>
                <option value="THREE_TO_FIVE">Plus de 3 à 5 ans</option>
                <option value="OVER_5">Plus de 5 ans</option>
              </select>
            </label>
            <label>
              Compte étudié
              <select className={field} value={state.account} onChange={(e) => update('account', e.target.value as Holding['account'])}>
                <option value="CTO">{accounts.CTO}</option>
                <option value="PEA">{accounts.PEA}</option>
              </select>
            </label>
            {([
              ['budgetEur', 'Budget à simuler (€)', 0, 1e9],
              ['maxHoldingPct', 'Plafond par titre (%)', 1, 100],
              ['maxSectorPct', 'Plafond par secteur (%)', 1, 100],
              ['stressPct', 'Baisse à simuler (%)', 1, 100],
            ] as const).map(([key, label, min, max]) => (
              <label key={key}>
                {label}
                <input className={field} type="number" min={min} max={max} step="any"
                  defaultValue={state[key]}
                  onBlur={(e) => {
                    const value = cleanNumber(e.currentTarget.valueAsNumber, min, max, state[key]);
                    update(key, value);
                    e.currentTarget.value = String(value);
                  }}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                />
              </label>
            ))}
          </div>
          {state.horizon !== 'OVER_5' && (
            <p className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
              Sur cet horizon, une baisse peut durer jusqu’à la date où tu auras besoin de l’argent. L’AMF conseille un horizon d’au moins cinq ans pour les actions détenues en direct.
              <a className="ml-1 underline" href="https://www.amf-france.org/fr/espace-epargnants/comprendre-les-produits-financiers/actions-obligations/actions/investir-en-actions-cotees-en-bourse" target="_blank" rel="noreferrer">Lire l’AMF</a>
            </p>
          )}
        </section>

        <section className={panel} aria-labelledby="advisor-holdings">
          <h2 id="advisor-holdings" className="flex items-center gap-2 text-base font-semibold"><Wallet className="size-4" /> Portefeuille local</h2>
          <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
            {(['CTO', 'PEA'] as const).map((account) => (
              <div key={account} className="rounded-md bg-slate-50 p-2 dark:bg-[#0B0F17]">
                <dt>{accounts[account]}</dt>
                <dd className="mt-1 font-mono font-semibold">{formatPrice(accountTotals[account], 'EUR')}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-sm">Total des deux comptes <span className="font-mono font-semibold">{formatPrice(exposure.total, 'EUR')}</span></p>
          {outdatedCount > 0 && <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
            {outdatedCount} position(s) avec une valorisation de plus de 7 jours ou sans date. Les totaux et simulations utilisent ces valeurs enregistrées.
          </p>}
          <PortfolioFiles state={state} stocks={stocks}
            onImport={(holdings, account, replace) => setState((current) => {
              const tickers = new Set(holdings.map((row) => row.ticker));
              const isins = new Set(holdings.flatMap((row) => row.isin ? [row.isin] : []));
              const kept = current.holdings.filter((row) => row.account !== account ||
                (!replace && !tickers.has(row.ticker) && !(row.isin && isins.has(row.isin))));
              return { ...current, holdings: [...kept, ...holdings] };
            })}
            onRestore={(restored) => {
              setState(restored);
              setProfileRevision((current) => current + 1);
              setHoldingTicker('');
              setHoldingValue('');
              setHoldingDate(localToday());
            }}
          />
          <form onSubmit={saveHolding} className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            <label>Ticker<input className={field} value={holdingTicker} required pattern={String.raw`[A-Za-z0-9.\^=\-]{1,20}`} onChange={(e) => setHoldingTicker(e.target.value.toUpperCase())} placeholder="ADBE" /></label>
            <label className="col-span-2 sm:col-span-1 sm:order-none">Compte<select aria-label="Compte de la position" className={field} value={holdingAccount} onChange={(e) => setHoldingAccount(e.target.value as Holding['account'])}><option value="CTO">{accounts.CTO}</option><option value="PEA">{accounts.PEA}</option></select></label>
            <label>Valeur en €<input className={field} type="number" inputMode="decimal" min="0.01" max="1000000000" step="0.01" value={holdingValue} onChange={(e) => setHoldingValue(e.target.value)} required /></label>
            <label>Date de valorisation<input className={field} type="date" max={localToday()} value={holdingDate} onChange={(e) => setHoldingDate(e.target.value)} required /></label>
            <button type="submit" className="col-span-full justify-self-start rounded-md bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800">Enregistrer la ligne</button>
          </form>
          {state.holdings.length ? (
            <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
              {state.holdings.map((holding) => (
                <li key={`${holding.ticker}:${holding.account}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <div><span><strong>{holding.ticker}</strong> · {accounts[holding.account]} · {formatPrice(holding.valueEur, 'EUR')}{holding.quantity !== undefined && ` · ${holding.quantity.toLocaleString('fr-FR', { maximumFractionDigits: 10 })} titre(s)`}</span>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {holding.valuedOn ? `Valorisation au ${formatDateOnly(holding.valuedOn)}` : 'Date de valorisation inconnue'}
                    </p>
                  </div>
                  <span className="flex gap-3">
                    <button className={link} type="button" onClick={() => {
                      setHoldingTicker(holding.ticker);
                      setHoldingAccount(holding.account);
                      setHoldingValue(String(holding.valueEur));
                      setHoldingDate(holding.valuedOn ?? '');
                    }}>Modifier</button>
                    <button className={link} type="button" aria-label={`Retirer ${holding.ticker} du ${holding.account}`} onClick={() => setState((current) => ({
                      ...current,
                      holdings: current.holdings.filter((entry) => entry.ticker !== holding.ticker || entry.account !== holding.account),
                    }))}>Retirer</button>
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className={`mt-3 ${muted}`}>Saisis la valeur de tes positions en euros. Le calcul agrège ton PEA et ton CTO.</p>}
        </section>

        <section className={panel} aria-labelledby="advisor-concentration">
          <h2 id="advisor-concentration" className="flex items-center gap-2 text-base font-semibold"><BarChart3 className="size-4" /> Concentration par secteur</h2>
          {exposure.total > 0 ? (
            <ul className="mt-3 space-y-3">
              {[...exposure.bySector.entries()].sort((a, b) => b[1] - a[1]).map(([sector, value]) => {
                const percent = value / exposure.total * 100;
                return (
                  <li key={sector} className="space-y-1">
                    <div className="flex justify-between gap-3 text-sm"><span>{sector}</span><span>{formatPct(percent, false)}{percent > state.maxSectorPct && ' · Au-dessus du plafond'}</span></div>
                    <progress className="h-2 w-full accent-blue-700" max={100} value={percent} aria-label={sector} />
                  </li>
                );
              })}
            </ul>
          ) : <p className={`mt-3 ${muted}`}>La répartition apparaît après l’ajout de tes positions.</p>}
          {exposure.bySector.has('Autres titres / ETF') && <p className={`mt-3 ${muted}`}>Les titres hors univers et les ETF sont regroupés sans détail de leurs sous-jacents.</p>}
        </section>

        <section className={panel} aria-labelledby="advisor-simulation">
          <h2 id="advisor-simulation" className="text-base font-semibold">Simuler une position</h2>
          <label className="mt-3 block text-sm">Ticker de l’action
            <input className={field} value={simulationTicker} onChange={(e) => setSimulationTicker(e.target.value.toUpperCase())} placeholder="Ex. SMCI" list="advisor-stock-symbols" />
          </label>
          <datalist id="advisor-stock-symbols">
            {stocks.filter((stock) => simulationTicker.length > 0 && stock.ticker.startsWith(simulationTicker)).slice(0, 20).map((stock) => <option key={stock.ticker} value={stock.ticker}>{stock.name}</option>)}
          </datalist>
          {selectedStock && scenario ? (
            <div className="mt-3 space-y-2 text-sm">
              <p>{selectedStock.name} · <strong>{selectedStock.graham.recommendationLabel}</strong></p>
              <p className={muted}>{selectedStock.graham.recommendationReason}</p>
              {!scenario.eligible ? <p>Éligibilité au PEA non confirmée pour ce titre.</p> : (
                <>
                  <dl className="grid grid-cols-2 gap-2 rounded-md bg-slate-50 p-3 dark:bg-[#0B0F17]">
                    <div><dt>Plafond simulé</dt><dd className="font-semibold">{formatPrice(scenario.maxAmount, 'EUR')}</dd></div>
                    <div><dt>Perte si baisse de {state.stressPct} %</dt><dd className="font-semibold">{formatPrice(-scenario.stressLoss || 0, 'EUR')}</dd></div>
                    <div><dt>Poids du titre après simulation</dt><dd>{formatPct(scenario.projectedWeight, false)}</dd></div>
                    <div><dt>Poids du secteur après simulation</dt><dd>{formatPct(scenario.projectedSectorWeight, false)}</dd></div>
                  </dl>
                  <p className={muted}>Le calcul inclut le budget complet dans le portefeuille. Le montant affiché est une limite de concentration, indépendante du signal boursier.</p>
                </>
              )}
              <button className={link} onClick={() => onSelectStock(selectedStock)} type="button">Ouvrir la fiche {selectedStock.ticker}</button>
            </div>
          ) : <p className={`mt-3 ${muted}`}>Sélectionne un ticker du screener pour voir l’impact sur ton portefeuille.</p>}
        </section>
      </div>

      <section className={panel} aria-labelledby="advisor-shortlist">
        <h2 id="advisor-shortlist" className="text-base font-semibold">Actions à examiner · {accounts[state.account]}</h2>
        {candidates.length ? (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {candidates.map((stock) => (
              <li key={stock.ticker}>
                <button type="button" onClick={() => setSimulationTicker(stock.ticker)}
                  className="w-full rounded-lg border border-slate-200 p-3 text-left hover:border-blue-500 dark:border-slate-800">
                  <span className="block font-semibold">{stock.ticker} · {stock.name}</span>
                  <span className="block text-sm">{stock.graham.recommendationLabel} · Décote prudente {formatPct(stock.graham.conservativeMarginPct)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={`mt-3 ${muted}`}>Aucun signal d’achat vérifié pour ce compte. <button type="button" className={link} onClick={onOpenSettings}>Configurer ou importer les données</button></p>
        )}
      </section>
    </section>
  );
}
