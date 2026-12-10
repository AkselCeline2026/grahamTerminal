import type { FinancialHistory, StockAsset } from '../types/stock';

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
  if (!response.ok) throw new Error(`Accès aux données FMP indisponible (HTTP ${response.status}).`);
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error('Données FMP indisponibles pour cette requête.');
  return data.filter((row): row is FmpRow => row !== null && typeof row === 'object' && !Array.isArray(row));
}

export async function fetchFmpBatchQuotes(stocks: StockAsset[], apiKey: string): Promise<RefreshResult> {
  const timestamp = new Date().toISOString();
  const key = apiKey.trim();
  const referenceResult = {
    timestamp,
    updatedStocks: stocks,
    updatedCount: 0,
    skippedCount: stocks.length,
    sourceLabel: 'Référence',
  };
  if (!key) return { ...referenceResult, error: 'Ajoute une clé FMP dans Paramètres ou importe un fichier de données.' };

  const map = new Map<string, FmpRow>();
  let error: string | undefined;
  for (let index = 0; index < stocks.length; index += BATCH_SIZE) {
    const symbols = stocks.slice(index, index + BATCH_SIZE).map(({ ticker }) => ticker).join(',');
    try {
      for (const row of await fmpRows('batch-quote', { symbols }, key)) {
        if (typeof row.symbol === 'string') map.set(row.symbol.toUpperCase(), row);
      }
    } catch (reason) {
      error = reason instanceof TypeError
        ? 'FMP n’a pas répondu depuis le navigateur. Vérifie la connexion ou utilise l’import local.'
        : reason instanceof Error ? reason.message : 'Données FMP indisponibles.';
      break;
    }
  }

  let updatedCount = 0;
  const updatedStocks = stocks.map((stock): StockAsset => {
    const row = map.get(stock.ticker.toUpperCase());
    const rawPrice = numeric(row?.price);
    const marketPriceAt = sourceDate(row?.timestamp);
    // FMP ne fournit pas toujours la devise dans les résultats groupés.
    const currency = row?.currency ?? (stock.market === 'US' ? 'USD' : null);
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
      quoteSource: SOURCE,
      lastUpdated: timestamp,
      isLive: true,
    };
  });

  if (updatedCount === 0) {
    return { ...referenceResult, error: error ?? 'Aucun cours daté compatible. Vérifie la couverture de ton offre FMP.' };
  }
  const skippedCount = stocks.length - updatedCount;
  return {
    updatedStocks,
    updatedCount,
    skippedCount,
    sourceLabel: SOURCE,
    timestamp,
    warning: skippedCount ? `${updatedCount} cours mis à jour. ${skippedCount} titres gardent leur dernier cours disponible.` : undefined,
  };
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
  const trailingEps = numeric(trailing?.epsDiluted);
  if (!periods.length && trailingEps === null) return null;
  const trailingOperatingCash = fromCurrency(trailingCash).find((row) => row.date === trailing?.date);
  const metrics = ratios.status === 'fulfilled' ? ratios.value.find((row) => row.symbol === symbol) : undefined;
  const financialHistory: FinancialHistory = {
    source: SOURCE,
    checkedAt: new Date().toISOString(),
    periods,
    trailingEps,
    operatingCashFlowTTM: numeric(trailingOperatingCash?.operatingCashFlow),
    netDebtToEbitda: numeric(metrics?.netDebtToEBITDATTM),
  };
  return {
    financialHistory,
    ...(trailingEps === null ? {} : { epsTTM: trailingEps }),
  };
}
