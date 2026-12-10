import { StockAsset } from '../types/stock';

interface FmpQuoteItem {
  symbol: string;
  price?: number;
  changePercentage?: number;
  changesPercentage?: number;
  eps?: number;
  pe?: number;
}

interface FmpKeyMetricsTtmItem {
  symbol?: string;
  netIncomePerShareTTM?: number;
  peRatioTTM?: number;
  debtToEquityTTM?: number;
  dividendYieldTTM?: number;
}

interface FmpRatiosTtmItem {
  symbol?: string;
  priceToEarningsRatioTTM?: number;
  debtToEquityRatioTTM?: number;
  dividendYieldTTM?: number;
}

export interface RefreshResult {
  updatedStocks: StockAsset[];
  updatedCount: number;
  skippedCount: number;
  timestamp: string;
  warning?: string;
  error?: string;
}

const FMP_STABLE_BASE = 'https://financialmodelingprep.com/stable';
const FMP_V3_BASE = 'https://financialmodelingprep.com/api/v3';

export async function fetchFmpBatchQuotes(
  stocks: StockAsset[],
  apiKey: string
): Promise<RefreshResult> {
  const cleanKey = apiKey.trim();
  const timestamp = new Date().toISOString();

  if (!cleanKey) {
    return {
      updatedStocks: stocks,
      updatedCount: 0,
      skippedCount: stocks.length,
      timestamp,
      error: 'Aucune clé API Financial Modeling Prep configurée.',
    };
  }

  const symbols = stocks.map((s) => s.ticker).join(',');
  let quotes: FmpQuoteItem[] = [];

  try {
    const stableUrl = `${FMP_STABLE_BASE}/batch-quote?symbols=${encodeURIComponent(symbols)}&apikey=${encodeURIComponent(cleanKey)}`;
    const res = await fetch(stableUrl);

    if (res.status === 401 || res.status === 403) {
      return {
        updatedStocks: stocks,
        updatedCount: 0,
        skippedCount: stocks.length,
        timestamp,
        error: 'Clé API FMP invalide ou accès refusé (HTTP ' + res.status + ').',
      };
    }

    if (res.status === 429) {
      return {
        updatedStocks: stocks,
        updatedCount: 0,
        skippedCount: stocks.length,
        timestamp,
        error: 'Limite de requêtes API FMP atteinte (HTTP 429). Réessayez plus tard.',
      };
    }

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        quotes = data;
      } else if (data && typeof data === 'object' && 'Error Message' in data) {
        return {
          updatedStocks: stocks,
          updatedCount: 0,
          skippedCount: stocks.length,
          timestamp,
          error: String((data as Record<string, unknown>)['Error Message']),
        };
      }
    }

    // Fallback vers /api/v3/quote si /stable/batch-quote n'est pas autorisé sur le plan de la clé
    if (quotes.length === 0) {
      const v3Url = `${FMP_V3_BASE}/quote/${encodeURIComponent(symbols)}?apikey=${encodeURIComponent(cleanKey)}`;
      const v3Res = await fetch(v3Url);
      if (v3Res.ok) {
        const v3Data = await v3Res.json();
        if (Array.isArray(v3Data)) {
          quotes = v3Data;
        }
      }
    }
  } catch (err) {
    return {
      updatedStocks: stocks,
      updatedCount: 0,
      skippedCount: stocks.length,
      timestamp,
      error:
        err instanceof Error
          ? `Erreur réseau lors de l'appel FMP : ${err.message}`
          : 'Erreur réseau lors de la connexion à Financial Modeling Prep.',
    };
  }

  if (quotes.length === 0) {
    return {
      updatedStocks: stocks,
      updatedCount: 0,
      skippedCount: stocks.length,
      timestamp,
      warning:
        'FMP n’a retourné aucune cotation pour ces symboles (les marchés hors US nécessitent un plan FMP supérieur). Valeurs de référence conservées.',
    };
  }

  const quoteMap = new Map<string, FmpQuoteItem>();
  for (const item of quotes) {
    if (item && item.symbol) {
      quoteMap.set(item.symbol.toUpperCase(), item);
    }
  }

  let updatedCount = 0;
  let skippedCount = 0;

  const updatedStocks = stocks.map((stock) => {
    const q = quoteMap.get(stock.ticker.toUpperCase());
    if (!q || typeof q.price !== 'number' || q.price <= 0) {
      skippedCount++;
      return stock;
    }

    updatedCount++;
    const nextPrice = q.price;
    const nextChange =
      typeof q.changePercentage === 'number'
        ? q.changePercentage
        : typeof q.changesPercentage === 'number'
          ? q.changesPercentage
          : stock.dayChangePct;
    const nextEps =
      typeof q.eps === 'number' && Number.isFinite(q.eps) && q.eps !== 0
        ? q.eps
        : stock.epsTTM;
    const nextPe =
      typeof q.pe === 'number' && Number.isFinite(q.pe) && q.pe > 0
        ? q.pe
        : nextEps > 0
          ? Number((nextPrice / nextEps).toFixed(2))
          : stock.peRatio;

    return {
      ...stock,
      price: nextPrice,
      dayChangePct: Number(nextChange.toFixed(2)),
      epsTTM: Number(nextEps.toFixed(2)),
      peRatio: Number(nextPe.toFixed(2)),
      lastUpdated: timestamp,
      isLive: true,
    };
  });

  const warning =
    skippedCount > 0
      ? `${updatedCount} titre(s) actualisé(s) via FMP. ${skippedCount} titre(s) non couverts par votre palier FMP ont conservé leurs données de référence.`
      : undefined;

  return {
    updatedStocks,
    updatedCount,
    skippedCount,
    timestamp,
    warning,
  };
}

export async function fetchSingleStockFundamentals(
  ticker: string,
  apiKey: string
): Promise<Partial<StockAsset> | null> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return null;

  try {
    const [ratiosRes, metricsRes] = await Promise.all([
      fetch(
        `${FMP_STABLE_BASE}/ratios-ttm?symbol=${encodeURIComponent(ticker)}&apikey=${encodeURIComponent(cleanKey)}`
      ),
      fetch(
        `${FMP_STABLE_BASE}/key-metrics-ttm?symbol=${encodeURIComponent(ticker)}&apikey=${encodeURIComponent(cleanKey)}`
      ),
    ]);

    const patch: Partial<StockAsset> = {};

    if (ratiosRes.ok) {
      const ratiosJson = await ratiosRes.json();
      const r: FmpRatiosTtmItem | undefined = Array.isArray(ratiosJson)
        ? ratiosJson[0]
        : undefined;
      if (r) {
        if (typeof r.debtToEquityRatioTTM === 'number' && Number.isFinite(r.debtToEquityRatioTTM)) {
          patch.debtToEquity = Number(r.debtToEquityRatioTTM.toFixed(2));
        }
        if (typeof r.dividendYieldTTM === 'number' && Number.isFinite(r.dividendYieldTTM)) {
          patch.dividendYieldPct = Number((r.dividendYieldTTM * 100).toFixed(2));
        }
        if (typeof r.priceToEarningsRatioTTM === 'number' && r.priceToEarningsRatioTTM > 0) {
          patch.peRatio = Number(r.priceToEarningsRatioTTM.toFixed(2));
        }
      }
    }

    if (metricsRes.ok) {
      const metricsJson = await metricsRes.json();
      const m: FmpKeyMetricsTtmItem | undefined = Array.isArray(metricsJson)
        ? metricsJson[0]
        : undefined;
      if (m) {
        if (typeof m.netIncomePerShareTTM === 'number' && m.netIncomePerShareTTM !== 0) {
          patch.epsTTM = Number(m.netIncomePerShareTTM.toFixed(2));
        }
        if (
          patch.debtToEquity === undefined &&
          typeof m.debtToEquityTTM === 'number' &&
          Number.isFinite(m.debtToEquityTTM)
        ) {
          patch.debtToEquity = Number(m.debtToEquityTTM.toFixed(2));
        }
        if (
          patch.dividendYieldPct === undefined &&
          typeof m.dividendYieldTTM === 'number' &&
          Number.isFinite(m.dividendYieldTTM)
        ) {
          patch.dividendYieldPct = Number((m.dividendYieldTTM * 100).toFixed(2));
        }
      }
    }

    return Object.keys(patch).length > 0 ? patch : null;
  } catch {
    return null;
  }
}
