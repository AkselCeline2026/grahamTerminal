import { useState } from 'react';
import { Download, FileUp, RotateCcw } from 'lucide-react';
import type { EnrichedStock } from '../types/stock';
import type { AdvisorState, Holding } from '../utils/advisor';
import {
  holdingsFromPreview,
  parseBrokerTables,
  suggestBrokerValues,
  type BrokerPosition,
  type BrokerPreview,
} from '../utils/brokerImport';
import { createPortfolioBackup, parsePortfolioBackup } from '../utils/portfolioBackup';
import { localToday } from '../utils/dates';
import { formatPrice } from '../utils/formatters';

const accounts = { CTO: 'CTO · Trading 212', PEA: 'PEA · BoursoBank' } as const;
const button = 'inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800';
const primary = 'rounded-md bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50';
const field = 'rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0B0F17]';
const hint = 'text-sm text-slate-600 dark:text-slate-300';
const PDF_SIZE_LIMIT = 12_000_000;
const DATA_SIZE_LIMIT = 4_000_000;

type Mode = 'import' | 'restore';
type EditablePosition = BrokerPosition & { selected: boolean };

interface Props {
  state: AdvisorState;
  stocks: EnrichedStock[];
  onImport: (holdings: Holding[], account: Holding['account'], replace: boolean) => void;
  onRestore: (state: AdvisorState) => void;
}

export function PortfolioFiles({ state, stocks, onImport, onRestore }: Props) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [account, setAccount] = useState<Holding['account']>('CTO');
  const [pasted, setPasted] = useState('');
  const [preview, setPreview] = useState<{ positions: EditablePosition[]; warnings: string[] } | null>(null);
  const [restorePreview, setRestorePreview] = useState<AdvisorState | null>(null);
  const [statementDate, setStatementDate] = useState('');
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  function switchMode(next: Mode | null) {
    setMode(next);
    setPreview(null);
    setRestorePreview(null);
    setReplace(false);
    setStatementDate('');
    setPasted('');
    setMessage(null);
  }

  function showError(reason: unknown) {
    setMessage({ error: true, text: reason instanceof Error ? reason.message : 'Ce fichier ne peut pas être lu.' });
  }

  function preparePreview(result: BrokerPreview) {
    const { positions, warnings } = suggestBrokerValues(result, stocks);
    if (positions.length > 2000) throw new Error('Cet import dépasse 2 000 positions.');
    setPreview({ positions: positions.map((position) => ({ ...position, selected: true })), warnings });
  }

  async function importFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    setBusy(true);
    setPreview(null);
    setStatementDate('');
    setMessage(null);
    try {
      const pdfFiles = files.filter((file) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
      if (pdfFiles.length) {
        if (files.length !== 1 || files[0].size > PDF_SIZE_LIMIT) {
          throw new Error('Choisis un seul relevé PDF de moins de 12 Mo.');
        }
        const { readBrokerPdf } = await import('../utils/brokerPdf');
        preparePreview(await readBrokerPdf(files[0]));
      } else {
        if (files.length > 12 || files.reduce((total, file) => total + file.size, 0) > DATA_SIZE_LIMIT) {
          throw new Error('Choisis au plus 12 fichiers CSV de 4 Mo au total.');
        }
        preparePreview(parseBrokerTables(await Promise.all(files.map((file) => file.text())), account));
      }
    } catch (reason) {
      showError(reason);
    } finally {
      setBusy(false);
    }
  }

  function previewPasted() {
    setMessage(null);
    setPreview(null);
    setStatementDate('');
    try {
      if (pasted.length > DATA_SIZE_LIMIT) throw new Error('Le tableau collé est trop volumineux.');
      preparePreview(parseBrokerTables([pasted], account));
    } catch (reason) {
      showError(reason);
    }
  }

  async function previewBackup(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setRestorePreview(null);
    setMessage(null);
    setBusy(true);
    try {
      if (file.size > DATA_SIZE_LIMIT) throw new Error('Choisis un fichier de sauvegarde de moins de 4 Mo.');
      setRestorePreview(parsePortfolioBackup(await file.text()));
    } catch (reason) {
      showError(reason);
    } finally {
      setBusy(false);
    }
  }

  function downloadBackup() {
    const blob = new Blob([createPortfolioBackup(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `graham-portefeuille-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function updateRow(index: number, patch: Partial<EditablePosition>) {
    setPreview((current) => current && {
      ...current,
      positions: current.positions.map((row, i) => i === index ? { ...row, ...patch } : row),
    });
  }

  function confirmImport() {
    if (!preview) return;
    try {
      const selected = preview.positions.filter((position) => position.selected);
      if (!selected.length) throw new Error('Sélectionne au moins une position.');
      const holdings = holdingsFromPreview(selected.map((row) => ({ ...row, valuedOn: row.valuedOn || statementDate })), account);
      onImport(holdings, account, replace);
      switchMode(null);
      setMessage({ error: false, text: `${holdings.length} position(s) importée(s) dans ${accounts[account]}.` });
    } catch (reason) {
      showError(reason);
    }
  }

  const selectedCount = preview?.positions.filter((position) => position.selected).length ?? 0;

  return (
    <div className="my-4 space-y-3 border-y border-slate-200 py-3 dark:border-slate-800">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={busy} aria-expanded={mode === 'import'} onClick={() => switchMode(mode === 'import' ? null : 'import')}>
          <FileUp aria-hidden="true" className="size-4" /> Importer un relevé
        </button>
        <button type="button" className={button} onClick={downloadBackup}>
          <Download aria-hidden="true" className="size-4" /> Sauvegarder
        </button>
        <button type="button" className={button} disabled={busy} aria-expanded={mode === 'restore'} onClick={() => switchMode(mode === 'restore' ? null : 'restore')}>
          <RotateCcw aria-hidden="true" className="size-4" /> Restaurer
        </button>
      </div>

      {mode === 'import' && (
        <div className="space-y-3">
          <label className="block text-sm font-semibold">
            Compte à importer
            <select className={`${field} mt-1 block w-full`} aria-label="Compte à importer" disabled={busy} value={account} onChange={(event) => {
              setAccount(event.target.value as Holding['account']);
              setPreview(null);
              setReplace(false);
              setStatementDate('');
              setMessage(null);
            }}>
              <option value="CTO">{accounts.CTO}</option>
              <option value="PEA">{accounts.PEA}</option>
            </select>
          </label>
          <p className={hint}>
            {account === 'CTO'
              ? 'Choisis ton export CSV des ordres Invest ou une confirmation de positions PDF.'
              : 'Choisis ton relevé de titres PDF ou colle le tableau « Mes positions » avec les en-têtes.'}
            {' '}Les fichiers restent dans ton navigateur.
          </p>
          <input type="file" aria-label="Choisir le relevé du courtier" accept=".csv,.tsv,.txt,.pdf,text/csv,application/pdf" multiple={account === 'CTO'} disabled={busy}
            onChange={(event) => void importFiles(event.currentTarget)} className="max-w-full text-sm" />
          <details>
            <summary className="cursor-pointer text-sm font-medium">Coller un tableau de positions</summary>
            <textarea className={`${field} mt-2 w-full`} rows={4} aria-label="Tableau du courtier"
              placeholder={'Ticker;Quantité;Valorisation EUR\nADBE;2;350,00'} value={pasted} disabled={busy}
              onChange={(event) => setPasted(event.target.value)} />
            <button type="button" className={button} disabled={busy || !pasted.trim()} onClick={previewPasted}>Prévisualiser le tableau</button>
          </details>
        </div>
      )}

      {busy && <p role="status" className={hint}>Lecture du fichier…</p>}

      {mode === 'import' && preview && (
        <section aria-label="Aperçu de l’import" className="space-y-3 rounded-lg bg-slate-50 p-3 dark:bg-[#0B0F17]">
          <h3 className="text-sm font-semibold">{selectedCount} position(s) sur {preview.positions.length} sélectionnée(s)</h3>
          {preview.warnings.length > 0 && (
            <ul className={`list-disc space-y-1 pl-4 ${hint}`}>
              {preview.warnings.slice(0, 5).map((warning) => <li key={warning}>{warning}</li>)}
              {preview.warnings.length > 5 && <li>{preview.warnings.length - 5} autre(s) ligne(s) à vérifier dans le relevé.</li>}
            </ul>
          )}
          <label className="block text-sm">
            Date commune pour les lignes sans date
            <input className={`${field} mt-1 block w-full`} type="date" max={localToday()} value={statementDate}
              onChange={(event) => setStatementDate(event.target.value)} />
          </label>
          <ul className="max-h-96 divide-y divide-slate-200 overflow-auto dark:divide-slate-800">
            {preview.positions.map((row, index) => (
              <li key={index} className="space-y-2 py-2">
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={row.selected}
                    onChange={(event) => updateRow(index, { selected: event.target.checked })} />
                  <span>{row.name || row.isin || row.ticker}{row.quantity !== undefined && ` · ${row.quantity.toLocaleString('fr-FR', { maximumFractionDigits: 10 })} titre(s)`}</span>
                </label>
                {row.reference && <p className="break-words text-xs text-slate-500 dark:text-slate-400">{row.reference.slice(0, 250)}</p>}
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <label>Ticker ou ISIN<input className={`${field} mt-1 w-full`} aria-label={`Ticker ou ISIN ligne ${index + 1}`}
                    value={row.ticker} disabled={!row.selected} onChange={(event) => updateRow(index, { ticker: event.target.value })} /></label>
                  <label>Valeur en €<input className={`${field} mt-1 w-full`} aria-label={`Valorisation EUR ligne ${index + 1}`}
                    inputMode="decimal" value={row.valuation} disabled={!row.selected} onChange={(event) => updateRow(index, { valuation: event.target.value, valuedOn: '', reference: undefined })} /></label>
                </div>
                <label className="block text-sm">Date de valorisation
                  <input className={`${field} mt-1 w-full`} type="date" max={localToday()} aria-label={`Date de valorisation ligne ${index + 1}`}
                    value={row.valuedOn || statementDate} disabled={!row.selected}
                    onChange={(event) => updateRow(index, { valuedOn: event.target.value })} />
                </label>
              </li>
            ))}
          </ul>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={replace} onChange={(event) => setReplace(event.target.checked)} />
            Remplacer toutes les positions de ce compte par les lignes sélectionnées
          </label>
          <p className={hint}>{replace
            ? `Les positions de ${accounts[account]} absentes de la sélection seront retirées. L’autre compte est conservé.`
            : 'Les titres importés sont ajoutés ou mis à jour. Les autres positions restent en place.'}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={selectedCount === 0} onClick={confirmImport}>
              {replace ? 'Remplacer les positions du compte' : 'Importer les positions sélectionnées'}
            </button>
            <button type="button" className={button} onClick={() => switchMode(null)}>Annuler</button>
          </div>
        </section>
      )}

      {mode === 'restore' && (
        <div className="space-y-3">
          <p className={hint}>Choisis une sauvegarde JSON de GrahamTerminal. Elle contient les positions et le profil d’investissement, sans clé API.</p>
          <input type="file" aria-label="Choisir la sauvegarde du portefeuille" accept=".json,application/json" disabled={busy}
            onChange={(event) => void previewBackup(event.currentTarget)} className="max-w-full text-sm" />
          {restorePreview && (
            <section aria-label="Aperçu de la restauration" className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-[#0B0F17]">
              <p>{restorePreview.holdings.length} position(s) dans la sauvegarde · {formatPrice(restorePreview.holdings.reduce((sum, row) => sum + row.valueEur, 0), 'EUR')}</p>
              <p className={hint}>La restauration remplace les {state.holdings.length} position(s) actuelles et le profil d’investissement de cet appareil.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} onClick={() => {
                  onRestore(restorePreview);
                  switchMode(null);
                  setMessage({ error: false, text: 'Portefeuille et profil restaurés.' });
                }}>Confirmer la restauration</button>
                <button type="button" className={button} onClick={() => switchMode(null)}>Annuler</button>
              </div>
            </section>
          )}
        </div>
      )}

      {message && <p className={`text-sm ${message.error ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    </div>
  );
}
