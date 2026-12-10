import type { FinancialHistory, StockAsset } from '../types/stock';
import { dateOnly } from './dates';

type ImportRow = Record<string, unknown>;

function object(value: unknown): ImportRow | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as ImportRow : null;
}

function number(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function date(value: unknown): string | null {
  const parsed = dateOnly(value);
  return parsed && parsed <= new Date().toISOString().slice(0, 10) ? parsed : null;
}

function readHistory(value: unknown): FinancialHistory | undefined {
  if (value === undefined) return undefined;
  const row = object(value);
  const checkedAt = date(row?.checkedAt);
  const reference = typeof row?.reference === 'string' ? row.reference.trim() : '';
  const trailingEps = number(row?.trailingEps);
  const operatingCashFlowTTM = number(row?.operatingCashFlowTTM);
  const netDebtToEbitda = number(row?.netDebtToEbitda);
  if (!checkedAt || !reference || reference.length > 200 || trailingEps === null ||
      operatingCashFlowTTM === null || netDebtToEbitda === null ||
      !Array.isArray(row?.periods) || row.periods.length !== 3) {
    throw new Error('Les fondamentaux exigent une référence, une date, trois exercices et les ratios TTM.');
  }
  const periods = row.periods.map((entry) => {
    const period = object(entry);
    const end = date(period?.date);
    const dilutedEps = number(period?.dilutedEps);
    const freeCashFlow = number(period?.freeCashFlow);
    if (!end || end > checkedAt || dilutedEps === null || freeCashFlow === null) {
      throw new Error('Chaque exercice nécessite une date valide, un BPA dilué et un cash-flow libre.');
    }
    return { date: end, dilutedEps, freeCashFlow };
  }).sort((a, b) => b.date.localeCompare(a.date));
  if (new Set(periods.map((period) => period.date)).size !== 3) throw new Error('Les dates des exercices doivent être distinctes.');
  const ttmPeriodEnd = row?.ttmPeriodEnd === undefined ? undefined : date(row.ttmPeriodEnd);
  if (ttmPeriodEnd === null || (ttmPeriodEnd && (ttmPeriodEnd > checkedAt || ttmPeriodEnd < periods[0].date))) {
    throw new Error('La clôture TTM doit être valide, cohérente avec les exercices et antérieure ou égale à la date de vérification.');
  }
  return { source: 'Import local', reference, checkedAt, ttmPeriodEnd, trailingEps, operatingCashFlowTTM, netDebtToEbitda, periods };
}

export function parseMarketImport(text: string, universe: StockAsset[]): Record<string, Partial<StockAsset>> {
  let payload: unknown;
  try {
    payload = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Le fichier doit contenir du JSON valide.');
  }
  if (!Array.isArray(payload) || !payload.length || payload.length > 1000) {
    throw new Error('Le fichier doit contenir un tableau de 1 à 1 000 titres.');
  }
  const byTicker = new Map(universe.map((stock) => [stock.ticker.toUpperCase(), stock]));
  const patches = new Map<string, Partial<StockAsset>>();
  for (const [index, raw] of payload.entries()) {
    const row = object(raw);
    const ticker = typeof row?.ticker === 'string' ? row.ticker.trim().toUpperCase() : '';
    const stock = byTicker.get(ticker);
    try {
      if (!stock) throw new Error('Ticker inconnu dans le screener.');
      if (patches.has(stock.ticker)) throw new Error('Ticker présent plusieurs fois.');
      if (row?.currency !== stock.currency) throw new Error(`Devise attendue : ${stock.currency}.`);
      const price = number(row.price);
      const marketPriceAt = date(row.quoteDate);
      if (price === null || price <= 0 || !marketPriceAt) throw new Error('Cours positif et date du cours valides requis.');
      const financialHistory = readHistory(row.financialHistory);
      const epsTTM = number(row.epsTTM) ?? financialHistory?.trailingEps;
      patches.set(stock.ticker, {
        price,
        marketPriceAt,
        quoteSource: 'Import local',
        quoteEpsTTM: number(row.epsTTM),
        dayChangePct: number(row.dayChangePct) ?? 0,
        isLive: false,
        lastUpdated: undefined,
        ...(epsTTM != null ? { epsTTM, peRatio: epsTTM > 0 ? price / epsTTM : 0 } : {}),
        ...(financialHistory ? { financialHistory } : {}),
      });
    } catch (reason) {
      throw new Error(`Titre ${ticker || index + 1} — ${reason instanceof Error ? reason.message : 'données invalides'}`);
    }
  }
  return Object.fromEntries(patches);
}
