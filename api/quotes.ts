import YahooFinance from 'yahoo-finance2';

const SYMBOL_REGEX = /^[A-Za-z0-9.\-=^]{1,20}$/;

const yahooFinance = new YahooFinance({
  suppressNotices: ['yahooSurvey'],
});

interface ReqLike {
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export interface NormalizedQuote {
  symbol: string;
  price: number;
  dayChangePct: number | null;
  epsTTM: number | null;
  peRatio: number | null;
  dividendYieldPct: number | null;
  currency: string | null;
}

function parseSymbols(req: ReqLike): string[] {
  let raw = '';
  if (req.query && req.query.symbols !== undefined) {
    raw = Array.isArray(req.query.symbols)
      ? req.query.symbols.join(',')
      : String(req.query.symbols);
  } else if (req.url) {
    const u = new URL(req.url, 'http://localhost');
    raw = u.searchParams.get('symbols') ?? '';
  }

  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => SYMBOL_REGEX.test(s))
    .slice(0, 30);
}

export default async function handler(req: ReqLike, res: ResLike) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const symbols = parseSymbols(req);
  if (symbols.length === 0) {
    return res.status(400).json({ error: 'Paramètre symbols invalide ou vide.' });
  }

  try {
    const rawQuotes = await yahooFinance.quote(symbols);
    const list = Array.isArray(rawQuotes) ? rawQuotes : [rawQuotes];

    const quotes: NormalizedQuote[] = [];
    for (const q of list) {
      if (!q || !q.symbol || typeof q.regularMarketPrice !== 'number') {
        continue;
      }

      // Les actions LSE (.L) sont souvent cotées en pence (GBp) alors que le BPA est en GBP (£)
      const isPence = q.currency === 'GBp' || q.currency === 'GBX';
      const normalizedPrice = isPence
        ? Number((q.regularMarketPrice / 100).toFixed(4))
        : q.regularMarketPrice;

      const eps =
        typeof q.epsTrailingTwelveMonths === 'number' &&
        Number.isFinite(q.epsTrailingTwelveMonths) &&
        q.epsTrailingTwelveMonths !== 0
          ? Number(q.epsTrailingTwelveMonths.toFixed(2))
          : null;

      const pe =
        typeof q.trailingPE === 'number' &&
        Number.isFinite(q.trailingPE) &&
        q.trailingPE > 0
          ? Number(q.trailingPE.toFixed(2))
          : eps && eps > 0
            ? Number((normalizedPrice / eps).toFixed(2))
            : null;

      const dayChangePct =
        typeof q.regularMarketChangePercent === 'number' &&
        Number.isFinite(q.regularMarketChangePercent)
          ? Number(q.regularMarketChangePercent.toFixed(2))
          : null;

      const dividendYieldPct =
        typeof q.dividendYield === 'number' &&
        Number.isFinite(q.dividendYield) &&
        q.dividendYield >= 0
          ? Number(q.dividendYield.toFixed(2))
          : null;

      quotes.push({
        symbol: q.symbol,
        price: normalizedPrice,
        dayChangePct,
        epsTTM: eps,
        peRatio: pe,
        dividendYieldPct,
        currency: isPence ? 'GBP' : (q.currency ?? null),
      });
    }

    return res.status(200).json({
      source: 'yahoo',
      timestamp: new Date().toISOString(),
      quotes,
    });
  } catch (err) {
    return res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Erreur lors de la récupération des cotations internationales.',
    });
  }
}
