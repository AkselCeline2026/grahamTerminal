import { StockAsset } from '../types/stock';

interface FmpQuoteItem {
  symbol: string;
  price?: number;
  changePercentage?: number;
  changesPercentage?: number;
  eps?: number;
  pe?: number;
}

interface YahooQuoteItem {
  symbol: string;
  price: number;
  dayChangePct: number | null;
  epsTTM: number | null;
  peRatio: number | null;
  dividendYieldPct: number | null;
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
  sourceLabel: string;
  timestamp: string;
  warning?: string;
  error?: string;
}

const FMP_STABLE_BASE = 'https://financialmodelingprep.com/stable';
const FMP_V3_BASE = 'https://financialmodelingprep.com/api/v3';

const QUOTE_CHUNK_SIZE = 50;

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function fetchYahooFallbackQuotes(
  tickers: string[]
): Promise<Map<string, YahooQuoteItem>> {
  const resultMap = new Map<string, YahooQuoteItem>();
  if (tickers.length === 0) return resultMap;

  const chunks = chunkArray(tickers, QUOTE_CHUNK_SIZE);
  const concurrency = 4;

  for (let i = 0; i < chunks.length; i += concurrency) {
    const batch = chunks.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (chunk) => {
        try {
          const res = await fetch(
            `/api/quotes?symbols=${encodeURIComponent(chunk.join(','))}`
          );
          if (!res.ok) return;
          const data = await res.json();
          if (data && Array.isArray(data.quotes)) {
            for (const q of data.quotes as YahooQuoteItem[]) {
              if (q && q.symbol && typeof q.price === 'number' && q.price > 0) {
                resultMap.set(q.symbol.toUpperCase(), q);
              }
            }
          }
        } catch {
          // Fallback géré par chunk
        }
      })
    );
  }
  return resultMap;
}

export async function fetchFmpBatchQuotes(
  stocks: StockAsset[],
  apiKey: string
): Promise<RefreshResult> {
  const cleanKey = apiKey.trim();
  const timestamp = new Date().toISOString();
  const isUsMarket = stocks.length > 0 && stocks[0].market === 'US';

  const fmpMap = new Map<string, FmpQuoteItem>();
  let fmpError: string | undefined;

  // 1. Interroger FMP en priorité pour le marché US si une clé est fournie (par lots de 50)
  if (cleanKey && isUsMarket) {
    const symbolChunks = chunkArray(
      stocks.map((s) => s.ticker),
      QUOTE_CHUNK_SIZE
    );
    for (const chunk of symbolChunks) {
      if (fmpError) break;
      const symbols = chunk.join(',');
      try {
        const stableUrl = `${FMP_STABLE_BASE}/batch-quote?symbols=${encodeURIComponent(symbols)}&apikey=${encodeURIComponent(cleanKey)}`;
        const res = await fetch(stableUrl);

        if (res.status === 401 || res.status === 403) {
          fmpError = 'Clé API FMP invalide ou accès refusé (HTTP ' + res.status + ').';
          break;
        }
        if (res.status === 429) {
          fmpError = 'Limite quotidienne FMP atteinte (HTTP 429). Bascule automatique sur le flux gratuit.';
          break;
        }

        let gotChunk = false;
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            gotChunk = true;
            for (const item of data as FmpQuoteItem[]) {
              if (item && item.symbol) {
                fmpMap.set(item.symbol.toUpperCase(), item);
              }
            }
          }
        }

        if (!gotChunk) {
          const v3Url = `${FMP_V3_BASE}/quote/${encodeURIComponent(symbols)}?apikey=${encodeURIComponent(cleanKey)}`;
          const v3Res = await fetch(v3Url);
          if (v3Res.ok) {
            const v3Data = await v3Res.json();
            if (Array.isArray(v3Data)) {
              for (const item of v3Data as FmpQuoteItem[]) {
                if (item && item.symbol) {
                  fmpMap.set(item.symbol.toUpperCase(), item);
                }
              }
            }
          }
        }
      } catch {
        fmpError = 'Connexion FMP indisponible ; bascule automatique sur le flux gratuit.';
        break;
      }
    }
  }

  // 2. Utiliser le proxy gratuit /api/quotes (Yahoo Finance) pour l'Europe, l'Asie et les titres manquants
  const missingTickers = stocks
    .filter((s) => {
      const fq = fmpMap.get(s.ticker.toUpperCase());
      return !fq || typeof fq.price !== 'number' || fq.price <= 0;
    })
    .map((s) => s.ticker);

  const yahooMap = await fetchYahooFallbackQuotes(missingTickers);

  let updatedViaFmp = 0;
  let updatedViaYahoo = 0;
  let skippedCount = 0;

  const updatedStocks = stocks.map((stock) => {
    const upper = stock.ticker.toUpperCase();
    const fq = fmpMap.get(upper);

    if (fq && typeof fq.price === 'number' && fq.price > 0) {
      updatedViaFmp++;
      const nextPrice = fq.price;
      const nextChange =
        typeof fq.changePercentage === 'number'
          ? fq.changePercentage
          : typeof fq.changesPercentage === 'number'
            ? fq.changesPercentage
            : stock.dayChangePct;
      const nextEps =
        typeof fq.eps === 'number' && Number.isFinite(fq.eps) && fq.eps !== 0
          ? fq.eps
          : stock.epsTTM;
      const nextPe =
        typeof fq.pe === 'number' && Number.isFinite(fq.pe) && fq.pe > 0
          ? fq.pe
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
    }

    const yq = yahooMap.get(upper);
    if (yq && typeof yq.price === 'number' && yq.price > 0) {
      updatedViaYahoo++;
      const nextEps =
        yq.epsTTM !== null && yq.epsTTM !== 0 ? yq.epsTTM : stock.epsTTM;
      const nextPe =
        yq.peRatio !== null && yq.peRatio > 0
          ? yq.peRatio
          : nextEps > 0
            ? Number((yq.price / nextEps).toFixed(2))
            : stock.peRatio;

      return {
        ...stock,
        price: yq.price,
        dayChangePct:
          yq.dayChangePct !== null ? yq.dayChangePct : stock.dayChangePct,
        epsTTM: Number(nextEps.toFixed(2)),
        peRatio: Number(nextPe.toFixed(2)),
        dividendYieldPct:
          yq.dividendYieldPct !== null
            ? yq.dividendYieldPct
            : stock.dividendYieldPct,
        lastUpdated: timestamp,
        isLive: true,
      };
    }

    skippedCount++;
    return stock;
  });

  const updatedCount = updatedViaFmp + updatedViaYahoo;
  const sourceLabel =
    updatedViaFmp > 0 && updatedViaYahoo > 0
      ? 'FMP + Yahoo Finance'
      : updatedViaFmp > 0
        ? 'Financial Modeling Prep'
        : 'Yahoo Finance (gratuit)';

  if (updatedCount === 0) {
    return {
      updatedStocks: stocks,
      updatedCount: 0,
      skippedCount: stocks.length,
      sourceLabel: 'Référence',
      timestamp,
      error:
        fmpError ||
        'Impossible de récupérer les cotations en direct pour le moment. Valeurs de référence conservées.',
    };
  }

  let warning: string | undefined;
  if (fmpError && updatedViaYahoo > 0) {
    warning = `${fmpError} ${updatedViaYahoo} titre(s) actualisé(s) via Yahoo Finance.`;
  } else if (skippedCount > 0) {
    warning = `${updatedCount} titre(s) actualisé(s) via ${sourceLabel}. ${skippedCount} titre(s) ont conservé leurs données de référence.`;
  }

  return {
    updatedStocks,
    updatedCount,
    skippedCount,
    sourceLabel,
    timestamp,
    warning,
  };
}

export async function fetchSingleStockFundamentals(
  ticker: string,
  apiKey: string
): Promise<Partial<StockAsset> | null> {
  const cleanKey = apiKey.trim();

  // 1. Essai FMP si clé présente
  if (cleanKey) {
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
          if (
            typeof r.debtToEquityRatioTTM === 'number' &&
            Number.isFinite(r.debtToEquityRatioTTM)
          ) {
            patch.debtToEquity = Number(r.debtToEquityRatioTTM.toFixed(2));
          }
          if (
            typeof r.dividendYieldTTM === 'number' &&
            Number.isFinite(r.dividendYieldTTM)
          ) {
            patch.dividendYieldPct = Number((r.dividendYieldTTM * 100).toFixed(2));
          }
          if (
            typeof r.priceToEarningsRatioTTM === 'number' &&
            r.priceToEarningsRatioTTM > 0
          ) {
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
          if (
            typeof m.netIncomePerShareTTM === 'number' &&
            m.netIncomePerShareTTM !== 0
          ) {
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

      if (Object.keys(patch).length > 0) {
        return patch;
      }
    } catch {
      // Poursuit vers le fallback Yahoo Finance gratuit
    }
  }

  // 2. Fallback gratuit /api/fundamentals (US, Europe, Asie)
  try {
    const res = await fetch(
      `/api/fundamentals?symbol=${encodeURIComponent(ticker)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.patch && Object.keys(data.patch).length > 0) {
      return data.patch as Partial<StockAsset>;
    }
    return null;
  } catch {
    return null;
  }
}
