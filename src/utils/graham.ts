import type { EnrichedStock, GrahamMetrics, StockAsset } from '../types/stock';

import { DAY_MS, dateOnly } from './dates';

export const MAX_TTM_AGE_DAYS = 180;
const CENTRAL_GROWTH_CAP = 5;
const RATE_STRESS = 0.5;
const STRONG_BUY_MARGIN = 30;

export function needsSectorValuation(stock: StockAsset): boolean {
  return stock.sector === 'Finance' || stock.sector === 'Immobilier';
}

function isRecent(date: string | undefined, maxDays: number, now: number): boolean {
  const age = now - Date.parse(date ?? '');
  return age >= 0 && age <= maxDays * DAY_MS;
}

export function computeIntrinsicAt(
  eps: number,
  growthPct: number,
  aaaBondYieldPct: number
): number | null {
  if (
    !Number.isFinite(eps) || eps <= 0 ||
    !Number.isFinite(growthPct) ||
    !Number.isFinite(aaaBondYieldPct) || aaaBondYieldPct <= 0
  ) return null;
  const value = (eps * (8.5 + 2 * Math.max(0, growthPct)) * 4.4) / aaaBondYieldPct;
  return Number.isFinite(value) ? value : null;
}

export function computeGrahamMetrics(
  stock: StockAsset,
  aaaBondYieldPct: number,
  maxGrowthCapPct = CENTRAL_GROWTH_CAP,
  customGrowthPct?: number,
  now = Date.now()
): GrahamMetrics {
  const history = stock.financialHistory;
  const quoteEps = stock.quoteEpsTTM ?? null;
  const reportedEps = history?.trailingEps ?? null;
  const trailingEps = reportedEps ?? quoteEps ?? stock.epsTTM;
  const periods = history?.periods.slice(0, 3) ?? [];
  const qualityReasons: string[] = [];
  const sectorSpecific = needsSectorValuation(stock);
  const recentQuote = isRecent(stock.marketPriceAt, 7, now);
  const fiscalEnd = dateOnly(history?.ttmPeriodEnd);
  const recentFundamentals = Boolean(fiscalEnd &&
    isRecent(fiscalEnd, MAX_TTM_AGE_DAYS, now) &&
    Date.parse(fiscalEnd) <= Date.parse(history?.checkedAt ?? '') &&
    (!periods.length || fiscalEnd >= periods[0].date));
  const historyUsable =
    isRecent(history?.checkedAt, 30, now) &&
    periods.length === 3 &&
    isRecent(periods[0].date, 550, now) &&
    periods.every(({ date, dilutedEps }, index) => {
      if (!Number.isFinite(dilutedEps)) return false;
      if (index === 0) return true;
      const gap = (Date.parse(periods[index - 1].date) - Date.parse(date)) / DAY_MS;
      return gap >= 300 && gap <= 430;
    });

  const annualEps = periods.map(({ dilutedEps }) => dilutedEps);
  const medianEps = historyUsable ? [...annualEps].sort((a, b) => a - b)[1] : null;
  const valuationEps = sectorSpecific ? null : Math.min(trailingEps, medianEps ?? trailingEps);

  if (sectorSpecific) {
    qualityReasons.push(
      stock.sector === 'Immobilier'
        ? 'Une analyse immobilière utilise les flux récurrents, les actifs et le refinancement.'
        : 'Secteur financier : vérifier les fonds propres, la solvabilité et les résultats récurrents.'
    );
  } else {
    if (!recentQuote) qualityReasons.push('Cours récent non vérifié.');
    if (!recentFundamentals) {
      qualityReasons.push(fiscalEnd
        ? `Période des fondamentaux trop ancienne ou incohérente. Clôture requise dans les ${MAX_TTM_AGE_DAYS} derniers jours.`
        : 'Date de clôture des fondamentaux sur douze mois manquante.');
    }
    if (!historyUsable) qualityReasons.push('Trois exercices consécutifs récents sont requis.');
    if (historyUsable && annualEps.some((eps) => eps <= 0)) {
      qualityReasons.push('Au moins un des trois derniers exercices est déficitaire.');
    }
    if (historyUsable && !periods.every(({ freeCashFlow }) => freeCashFlow !== null && freeCashFlow > 0)) {
      qualityReasons.push('Cash-flow libre positif à confirmer sur chacun des trois exercices.');
    }
    if (historyUsable && !((history?.operatingCashFlowTTM ?? 0) > 0)) {
      qualityReasons.push('Cash-flow opérationnel positif à confirmer sur douze mois.');
    }
    if (historyUsable && (history?.netDebtToEbitda == null || history.netDebtToEbitda > 2.5)) {
      qualityReasons.push('Dette nette / EBITDA de 2,5× maximum à confirmer.');
    }
    if (historyUsable && (
      reportedEps === null || reportedEps <= 0 ||
      (quoteEps !== null && (quoteEps <= 0 || Math.abs(reportedEps / quoteEps - 1) > 0.15))
    )) {
      qualityReasons.push('BPA des sources à réconcilier, notamment après un split.');
    }
    if (historyUsable && medianEps !== null && medianEps > 0 && reportedEps !== null && reportedEps > medianEps * 2.5) {
      qualityReasons.push('BPA récent très supérieur à la médiane : vérifier les opérations exceptionnelles et les splits.');
    }
  }

  const latestEps = annualEps[0];
  const oldestEps = annualEps[2];
  const historicalGrowth = historyUsable && oldestEps > 0 && latestEps > 0
    ? (Math.sqrt(latestEps / oldestEps) - 1) * 100
    : 0;
  const rawGrowth = customGrowthPct ?? stock.growth5yPct;
  const allowedGrowth = Math.max(0, Math.min(
    Number.isFinite(maxGrowthCapPct) ? maxGrowthCapPct : 0,
    CENTRAL_GROWTH_CAP,
    historicalGrowth
  ));
  const gEffective = sectorSpecific ? 0 : Math.max(0, Math.min(
    Number.isFinite(rawGrowth) ? rawGrowth : 0,
    allowedGrowth
  ));

  const validPrice = Number.isFinite(stock.price) && stock.price > 0;
  const intrinsicValue = validPrice && valuationEps !== null
    ? computeIntrinsicAt(valuationEps, gEffective, aaaBondYieldPct)
    : null;
  const conservativeValue = intrinsicValue !== null && historyUsable && recentFundamentals && valuationEps !== null
    ? computeIntrinsicAt(valuationEps, 0, aaaBondYieldPct + RATE_STRESS)
    : null;
  const marginOfSafetyPct = intrinsicValue === null ? null : (1 - stock.price / intrinsicValue) * 100;
  const conservativeMarginPct = conservativeValue === null ? null : (1 - stock.price / conservativeValue) * 100;
  const qualityPassed = qualityReasons.length === 0;
  const strongBuyPrice = conservativeValue !== null && qualityPassed
    ? conservativeValue * (1 - STRONG_BUY_MARGIN / 100)
    : null;
  const provisional = !sectorSpecific && (!recentQuote || !historyUsable || !recentFundamentals);
  const passesPE = stock.peRatio > 0 && stock.peRatio < 15;
  const passesDebt = stock.debtToEquity >= 0 && stock.debtToEquity < 1;
  const paysDividend = stock.dividendYieldPct > 0;
  const defensiveScore = Number(passesPE) + Number(passesDebt) + Number(paysDividend);

  let recommendation: GrahamMetrics['recommendation'] = 'HOLD';
  let recommendationLabel = 'À surveiller';
  let recommendationReason = 'Attendre une décote suffisante dans le scénario prudent.';

  if (sectorSpecific) {
    recommendationLabel = 'Analyse sectorielle';
    recommendationReason = qualityReasons[0];
  } else if (provisional) {
    recommendationLabel = 'À vérifier';
    recommendationReason = qualityReasons[0];
  } else if (marginOfSafetyPct === null || marginOfSafetyPct < 0) {
    recommendation = 'AVOID';
    recommendationLabel = 'À éviter';
    recommendationReason = intrinsicValue === null
      ? 'Valorisation indisponible avec le BPA, le cours ou le taux saisi.'
      : 'Le cours dépasse la valeur du scénario central.';
  } else if (!qualityPassed) {
    recommendation = 'RISKY';
    recommendationLabel = 'Risqué';
    recommendationReason = qualityReasons[0];
  } else if (strongBuyPrice !== null && stock.price <= strongBuyPrice) {
    recommendation = 'STRONG_BUY';
    recommendationLabel = 'Fortement acheter';
    recommendationReason = 'Au moins 30 % de décote dans le scénario prudent. Historique, trésorerie et endettement conformes aux seuils du modèle.';
  } else if (conservativeMarginPct !== null && conservativeMarginPct >= 15) {
    recommendation = 'BUY';
    recommendationLabel = 'Acheter';
    recommendationReason = 'Au moins 15 % de décote dans le scénario prudent et fondamentaux conformes aux seuils du modèle.';
  }

  return {
    valuationEps,
    provisional,
    conservativeValue,
    conservativeMarginPct,
    strongBuyPrice,
    qualityReasons,
    gEffective,
    gWasCapped: rawGrowth > gEffective,
    impliedGrowthPct: intrinsicValue !== null && valuationEps !== null
      ? ((stock.price * aaaBondYieldPct) / (valuationEps * 4.4) - 8.5) / 2
      : null,
    intrinsicValue,
    marginOfSafetyPct,
    targetPrice20: intrinsicValue === null ? null : intrinsicValue * 0.8,
    targetPrice30: intrinsicValue === null ? null : intrinsicValue * 0.7,
    targetPrice50: intrinsicValue === null ? null : intrinsicValue * 0.5,
    passesPE,
    passesDebt,
    paysDividend,
    defensiveScore,
    valuationStatus: marginOfSafetyPct === null ? 'invalid'
      : marginOfSafetyPct >= 20 ? 'undervalued'
      : marginOfSafetyPct >= 0 ? 'fair'
      : 'overvalued',
    recommendation,
    recommendationLabel,
    recommendationReason,
  };
}

export function enrichStocks(
  stocks: StockAsset[],
  aaaBondYieldPct: number,
  maxGrowthCapPct: number,
  growthOverrides: Record<string, number>,
  now = Date.now(),
): EnrichedStock[] {
  return stocks.map((stock) => {
    const customGrowthOverride = growthOverrides[stock.ticker];
    return {
      ...stock,
      graham: computeGrahamMetrics(stock, aaaBondYieldPct, maxGrowthCapPct, customGrowthOverride, now),
      customGrowthOverride,
    };
  });
}
