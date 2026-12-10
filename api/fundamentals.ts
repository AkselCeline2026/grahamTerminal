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

function parseSymbol(req: ReqLike): string {
  let raw = '';
  if (req.query && req.query.symbol !== undefined) {
    raw = Array.isArray(req.query.symbol)
      ? String(req.query.symbol[0] ?? '')
      : String(req.query.symbol);
  } else if (req.url) {
    const u = new URL(req.url, 'http://localhost');
    raw = u.searchParams.get('symbol') ?? '';
  }
  const clean = raw.trim();
  return SYMBOL_REGEX.test(clean) ? clean : '';
}

export default async function handler(req: ReqLike, res: ResLike) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const symbol = parseSymbol(req);
  if (!symbol) {
    return res.status(400).json({ error: 'Symbole invalide.' });
  }

  try {
    const summary = await yahooFinance.quoteSummary(symbol, {
      modules: ['defaultKeyStatistics', 'financialData', 'summaryDetail'],
    });

    const patch: Record<string, number> = {};

    const eps = summary.defaultKeyStatistics?.trailingEps;
    if (typeof eps === 'number' && Number.isFinite(eps) && eps !== 0) {
      patch.epsTTM = Number(eps.toFixed(2));
    }

    const pe = summary.summaryDetail?.trailingPE;
    if (typeof pe === 'number' && Number.isFinite(pe) && pe > 0) {
      patch.peRatio = Number(pe.toFixed(2));
    }

    // Yahoo renvoie debtToEquity en pourcentage (ex: 45.2 signifie 0.452)
    const dtePct = summary.financialData?.debtToEquity;
    if (typeof dtePct === 'number' && Number.isFinite(dtePct) && dtePct >= 0) {
      patch.debtToEquity = Number((dtePct / 100).toFixed(2));
    }

    const div = summary.summaryDetail?.dividendYield;
    if (typeof div === 'number' && Number.isFinite(div) && div >= 0) {
      patch.dividendYieldPct = Number((div * 100).toFixed(2));
    }

    return res.status(200).json({
      source: 'yahoo',
      symbol,
      patch,
    });
  } catch (err) {
    return res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Impossible de récupérer les ratios TTM pour ce titre.',
    });
  }
}
