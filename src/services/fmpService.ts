import type { FinancialHistory, StockAsset } from '../types/stock';
import { dateOnly, DAY_MS } from '../utils/dates';
import { MAX_TTM_AGE_DAYS } from '../utils/graham';

type FmpRow = Record<string, unknown>;

export interface RefreshResult {
  updatedStocks: StockAsset[];
  updatedCount: number;
  skippedCount: number;
  sourceLabel: string;
  timestamp: string;
  warning?: string;
  error?: string;
}

const BASE_URL = 'https://financialmodelingprep.com/stable/';
const SOURCE = 'Financial Modeling Prep';
const BATCH_SIZE = 50;
const FREE_QUOTE_LIMIT = 8;
const TWELVE_DATA = 'Twelve Data';

class ProviderError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

function numeric(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sourceDate(value: unknown): string | undefined {
  const timestamp = numeric(value);
  if (timestamp === null || timestamp <= 0) return undefined;
  const millis = timestamp >= 1e12 ? timestamp : timestamp * 1000;
  return millis <= Date.now() ? new Date(millis).toISOString() : undefined;
}

async function fmpRows(endpoint: string, params: Record<string, string>, apiKey: string): Promise<FmpRow[]> {
  const url = new URL(endpoint, BASE_URL);
  url.search = new URLSearchParams({ ...params, apikey: apiKey }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000), referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new ProviderError(
    response.status,
    response.status === 402
      ? 'Cette donnée FMP est exclue de ton offre. Essaie une autre source ou importe les données.'
      : `Accès aux données FMP indisponible (HTTP ${response.status}).`
  );
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error('Données FMP indisponibles pour cette requête.');
  return data.filter((row): row is FmpRow => row !== null && typeof row === 'object' && !Array.isArray(row));
}

function quoteResult(
  stocks: StockAsset[],
  rows: Map<string, FmpRow>,
  timestamp: string,
  source: 'Financial Modeling Prep' | 'Twelve Data',
  error?: string,
  note?: string,
): RefreshResult {
  let updatedCount = 0;
  const updatedStocks = stocks.map((stock): StockAsset => {
    const row = rows.get(stock.ticker.toUpperCase());
    const rawPrice = numeric(row?.price);
    const marketPriceAt = sourceDate(row?.timestamp);
    // FMP ne fournit pas toujours la devise dans les résultats groupés.
    const currency = row?.currency ?? (source === SOURCE && stock.market === 'US' ? 'USD' : null);
    const pence = currency === 'GBp' || currency === 'GBX';
    if (rawPrice === null || rawPrice <= 0 || !marketPriceAt || (pence ? 'GBP' : currency) !== stock.currency) {
      return stock;
    }
    const price = pence ? rawPrice / 100 : rawPrice;
    const quoteEpsTTM = numeric(row?.eps);
    const epsTTM = quoteEpsTTM ?? stock.epsTTM;
    updatedCount++;
    return {
      ...stock,
      price,
      epsTTM,
      quoteEpsTTM,
      peRatio: epsTTM > 0 ? price / epsTTM : 0,
      dayChangePct: numeric(row?.changePercentage ?? row?.changesPercentage) ?? 0,
      marketPriceAt,
      quoteSource: source,
      lastUpdated: timestamp,
      isLive: true,
    };
  });

  const skippedCount = stocks.length - updatedCount;
  return {
    updatedStocks,
    updatedCount,
    skippedCount,
    sourceLabel: updatedCount ? source : 'Référence',
    timestamp,
    error: updatedCount ? undefined : error ?? `Aucun cours daté compatible chez ${source}.`,
    warning: updatedCount
      ? [skippedCount ? `${updatedCount} cours mis à jour. ${skippedCount} titres gardent leur dernier cours disponible.` : '', note].filter(Boolean).join(' ') || undefined
      : undefined,
  };
}

function addQuotes(rows: Map<string, FmpRow>, result: FmpRow[]) {
  for (const row of result) {
    if (typeof row.symbol === 'string') rows.set(row.symbol.toUpperCase(), row);
  }
}

export async function fetchFmpBatchQuotes(stocks: StockAsset[], apiKey: string): Promise<RefreshResult> {
  const timestamp = new Date().toISOString();
  const key = apiKey.trim();
  const quotes = new Map<string, FmpRow>();
  let error: string | undefined;
  let note: string | undefined;
  if (!key) return quoteResult(stocks, quotes, timestamp, SOURCE, 'Ajoute une clé FMP dans Paramètres ou importe un fichier.');

  for (let index = 0; index < stocks.length; index += BATCH_SIZE) {
    const symbols = stocks.slice(index, index + BATCH_SIZE).map(({ ticker }) => ticker).join(',');
    try {
      addQuotes(quotes, await fmpRows('batch-quote', { symbols }, key));
    } catch (reason) {
      if (reason instanceof ProviderError && reason.status === 402) {
        note = 'L’offre FMP exclut les cours groupés. L’essai par titre est limité à 8 symboles.';
        const priority = stocks.filter(({ ticker }) => !quotes.has(ticker.toUpperCase())).slice(0, FREE_QUOTE_LIMIT);
        const individual = await Promise.allSettled(priority.map(({ ticker }) => fmpRows('quote', { symbol: ticker }, key)));
        for (const result of individual) {
          if (result.status === 'fulfilled') addQuotes(quotes, result.value);
        }
        error = 'FMP ne couvre aucun des titres consultés avec cette offre. Essaie Twelve Data pour les actions US ou l’import local.';
      } else {
        error = reason instanceof TypeError
          ? 'FMP n’a pas répondu depuis le navigateur. Vérifie la connexion ou utilise l’import local.'
          : reason instanceof ProviderError ? reason.message : 'Données FMP indisponibles.';
      }
      break;
    }
  }

  return quoteResult(stocks, quotes, timestamp, SOURCE, error, note);
}

let lastTwelveRequestAt: number | null = null;

export async function fetchTwelveDataQuotes(stocks: StockAsset[], key: string): Promise<RefreshResult> {
  const timestamp = new Date().toISOString();
  const quotes = new Map<string, FmpRow>();
  const priority = stocks.filter((stock) => stock.market === 'US' && stock.currency === 'USD').slice(0, FREE_QUOTE_LIMIT);
  const empty = (message: string) => quoteResult(stocks, quotes, timestamp, TWELVE_DATA, message);
  if (!priority.length) return empty('Le mode gratuit Twelve Data est réservé ici aux actions cotées en dollars aux États-Unis.');
  if (lastTwelveRequestAt !== null && Date.now() - lastTwelveRequestAt < 60_000) {
    return empty('Twelve Data gratuit : attends une minute entre deux actualisations.');
  }

  const url = new URL('https://api.twelvedata.com/quote');
  url.search = new URLSearchParams({ symbol: priority.map(({ ticker }) => ticker).join(','), apikey: key.trim() }).toString();
  lastTwelveRequestAt = Date.now();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000), referrerPolicy: 'no-referrer' });
    if (!response.ok) return empty(`Twelve Data indisponible (HTTP ${response.status}).`);
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) return empty('Réponse Twelve Data invalide.');
    const payload = data as FmpRow;
    if (payload.status === 'error') {
      return empty(payload.code === 429
        ? 'Quota Twelve Data atteint. Réessaie plus tard.'
        : 'Twelve Data a refusé la requête. Vérifie ta clé et l’accès aux cotations US.');
    }
    const rows = typeof payload.symbol === 'string' ? [payload] : Object.values(payload);
    for (const item of rows) {
      if (!item || typeof item !== 'object') continue;
      const row = item as FmpRow;
      if (typeof row.symbol !== 'string' || row.status === 'error' || row.currency !== 'USD') continue;
      const num = (value: unknown) => typeof value === 'string' && value.trim() ? Number(value) : value;
      quotes.set(row.symbol.toUpperCase(), {
        price: num(row.close), currency: row.currency, timestamp: num(row.timestamp),
        changePercentage: num(row.percent_change),
      });
    }
  } catch {
    return empty('Twelve Data n’a pas répondu depuis le navigateur. Vérifie la connexion.');
  }
  return quoteResult(stocks, quotes, timestamp, TWELVE_DATA, undefined, 'Mode gratuit : jusqu’à 8 titres US par actualisation.');
}

export async function fetchSingleStockFundamentals(
  stock: StockAsset,
  apiKey: string
): Promise<Partial<StockAsset> | null> {
  const key = apiKey.trim();
  if (!key) return null;
  const { ticker: symbol, currency } = stock;
  const [income, cash, trailingIncome, trailingCash, ratios] = await Promise.allSettled([
    fmpRows('income-statement', { symbol, period: 'annual', limit: '3' }, key),
    fmpRows('cash-flow-statement', { symbol, period: 'annual', limit: '3' }, key),
    fmpRows('income-statement-ttm', { symbol, limit: '1' }, key),
    fmpRows('cash-flow-statement-ttm', { symbol, limit: '1' }, key),
    fmpRows('key-metrics-ttm', { symbol }, key),
  ]);
  const fromCurrency = (result: PromiseSettledResult<FmpRow[]>) =>
    result.status === 'fulfilled'
      ? result.value.filter((row) => row.symbol === symbol && row.reportedCurrency === currency)
      : [];

  const cashByDate = new Map(fromCurrency(cash).map((row) => [row.date, numeric(row.freeCashFlow)]));
  const periods = fromCurrency(income).flatMap((row) => {
    const dilutedEps = numeric(row.epsDiluted);
    if (typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || dilutedEps === null) return [];
    return [{ date: row.date, dilutedEps, freeCashFlow: cashByDate.get(row.date) ?? null }];
  }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);

  const trailing = fromCurrency(trailingIncome)[0];
  let ttmPeriodEnd = dateOnly(trailing?.date);
  let trailingEps = numeric(trailing?.epsDiluted);
  let operatingCashFlowTTM = numeric(fromCurrency(trailingCash).find((row) => row.date === trailing?.date)?.operatingCashFlow);
  let reference: string | undefined;
  const now = Date.now();
  const ttmAge = now - Date.parse(ttmPeriodEnd ?? '');
  const needsQuarterly = !(ttmAge >= 0 && ttmAge <= MAX_TTM_AGE_DAYS * DAY_MS) ||
    !ttmPeriodEnd || ttmPeriodEnd < (periods[0]?.date ?? '') || trailingEps === null || operatingCashFlowTTM === null;
  if (periods.length && needsQuarterly) {
    const quarterParams = { symbol, period: 'quarter', limit: '4' };
    const [quarterIncome, quarterCash] = await Promise.allSettled([
      fmpRows('income-statement', quarterParams, key),
      fmpRows('cash-flow-statement', quarterParams, key),
    ]);
    const quarters = fromCurrency(quarterIncome)
      .filter((row) => dateOnly(row.date) !== undefined && /^Q[1-4]$/.test(String(row.period)))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const dates = quarters.map((row) => Date.parse(String(row.date)));
    const latestQuarterEnd = dateOnly(quarters[0]?.date);
    const latestAge = now - dates[0];
    const complete = quarters.length === 4 && latestQuarterEnd && latestQuarterEnd >= periods[0].date &&
      latestAge >= 0 && latestAge <= MAX_TTM_AGE_DAYS * DAY_MS &&
      dates.slice(1).every((date, index) => {
        const gap = (dates[index] - date) / DAY_MS;
        return gap >= 65 && gap <= 120;
      });
    if (complete) {
      const byDate = new Map(fromCurrency(quarterCash).map((row) => [row.date, row]));
      const eps = quarters.map((row) => numeric(row.epsDiluted));
      const flows = quarters.map((row) => numeric(byDate.get(row.date)?.operatingCashFlow));
      if (eps.every((value) => value !== null) && flows.every((value) => value !== null)) {
        ttmPeriodEnd = latestQuarterEnd;
        trailingEps = eps.reduce((total, value) => total + value, 0);
        operatingCashFlowTTM = flows.reduce((total, value) => total + value, 0);
        reference = 'Estimation sur quatre trimestres publiés. Le BPA estimé est la somme des BPA dilués trimestriels.';
      }
    }
  }
  if (!periods.length && trailingEps === null) return null;
  const metrics = ratios.status === 'fulfilled' ? ratios.value.find((row) => row.symbol === symbol) : undefined;
  const financialHistory: FinancialHistory = {
    source: SOURCE,
    checkedAt: new Date(now).toISOString(),
    ttmPeriodEnd,
    periods,
    trailingEps,
    operatingCashFlowTTM,
    reference,
    netDebtToEbitda: numeric(metrics?.netDebtToEBITDATTM),
  };
  return {
    financialHistory,
    ...(trailingEps === null ? {} : { epsTTM: trailingEps }),
  };
}
