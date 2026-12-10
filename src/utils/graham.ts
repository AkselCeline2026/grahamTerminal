import {
  EnrichedStock,
  GrahamMetrics,
  RecommendationLevel,
  StockAsset,
} from '../types/stock';

/**
 * Formule révisée de Benjamin Graham :
 * V = (BPA * (8.5 + 2g) * 4.4) / Y
 * - BPA (EPS) : Bénéfice par action TTM
 * - g : Taux de croissance annuel estimé sur 5 ans (en %, plafonné par sécurité à maxGrowthCapPct, défaut 15%)
 * - Y : Rendement actuel des obligations AAA (en %, défaut 4.8%)
 */
export function computeIntrinsicAt(
  epsTTM: number,
  growthPct: number,
  aaaBondYieldPct: number
): number | null {
  if (epsTTM <= 0 || aaaBondYieldPct <= 0) return null;
  return (epsTTM * (8.5 + 2 * Math.max(0, growthPct)) * 4.4) / aaaBondYieldPct;
}

export function computeGrahamMetrics(
  stock: StockAsset,
  aaaBondYieldPct: number,
  maxGrowthCapPct = 15,
  customGrowthPct?: number
): GrahamMetrics {
  const rawGrowth =
    customGrowthPct !== undefined ? customGrowthPct : stock.growth5yPct;
  const clampedCap = Math.max(0, Math.min(maxGrowthCapPct, 30));
  const gEffective = Math.max(0, Math.min(rawGrowth, clampedCap));
  const gWasCapped = rawGrowth > clampedCap;

  const passesPE = stock.peRatio > 0 && stock.peRatio < 15;
  const passesDebt = stock.debtToEquity >= 0 && stock.debtToEquity < 1;
  const paysDividend = stock.dividendYieldPct > 0;
  const defensiveScore =
    (passesPE ? 1 : 0) + (passesDebt ? 1 : 0) + (paysDividend ? 1 : 0);

  if (stock.epsTTM <= 0 || aaaBondYieldPct <= 0 || stock.price <= 0) {
    return {
      gEffective,
      gWasCapped,
      impliedGrowthPct: null,
      intrinsicValue: null,
      marginOfSafetyPct: null,
      targetPrice20: null,
      targetPrice30: null,
      targetPrice50: null,
      passesPE,
      passesDebt,
      paysDividend,
      defensiveScore,
      valuationStatus: 'invalid',
      recommendation: 'AVOID',
      recommendationLabel: 'Pas acheter · À éviter',
      recommendationReason:
        'BPA négatif ou nul : entreprise non rentable selon les critères de Graham.',
    };
  }

  const intrinsicValue =
    (stock.epsTTM * (8.5 + 2 * gEffective) * 4.4) / aaaBondYieldPct;

  const impliedGrowthPct =
    ((stock.price * aaaBondYieldPct) / (stock.epsTTM * 4.4) - 8.5) / 2;

  const marginOfSafetyPct =
    ((intrinsicValue - stock.price) / intrinsicValue) * 100;

  const targetPrice20 = intrinsicValue * 0.8;
  const targetPrice30 = intrinsicValue * 0.7;
  const targetPrice50 = intrinsicValue * 0.5;

  let valuationStatus: GrahamMetrics['valuationStatus'] = 'overvalued';
  if (marginOfSafetyPct >= 20) {
    valuationStatus = 'undervalued';
  } else if (marginOfSafetyPct >= 0) {
    valuationStatus = 'fair';
  }

  let recommendation: RecommendationLevel;
  let recommendationLabel: string;
  let recommendationReason: string;

  if (marginOfSafetyPct < 0) {
    recommendation = 'AVOID';
    recommendationLabel = 'Pas acheter · À éviter';
    recommendationReason =
      'Cours supérieur à la valeur intrinsèque : aucune marge de sécurité (action surévaluée).';
  } else if (stock.debtToEquity >= 1.5 || defensiveScore === 0) {
    recommendation = 'RISKY';
    recommendationLabel = 'Risqué';
    recommendationReason =
      stock.debtToEquity >= 1.5
        ? 'Ratio Dette/Fonds propres élevé (≥ 1,5) : risque financier malgré la décote.'
        : 'Aucun des 3 critères défensifs de Graham n’est respecté.';
  } else if (marginOfSafetyPct >= 30 && defensiveScore >= 2) {
    recommendation = 'STRONG_BUY';
    recommendationLabel = 'Fortement acheter';
    recommendationReason =
      'Décote supérieure à 30 % avec des fondamentaux défensifs solides.';
  } else if (marginOfSafetyPct >= 20) {
    recommendation = 'BUY';
    recommendationLabel = 'Acheter';
    recommendationReason =
      'Marge de sécurité d’au moins 20 % offrant un coussin protecteur satisfaisant.';
  } else if (defensiveScore >= 2) {
    recommendation = 'HOLD';
    recommendationLabel = 'À surveiller';
    recommendationReason =
      'Proche de la juste valeur (marge < 20 %) : attendre un repli vers le prix cible -20 %.';
  } else {
    recommendation = 'RISKY';
    recommendationLabel = 'Risqué';
    recommendationReason =
      'Marge de sécurité inférieure à 20 % et critères défensifs incomplets.';
  }

  return {
    gEffective,
    gWasCapped,
    impliedGrowthPct,
    intrinsicValue,
    marginOfSafetyPct,
    targetPrice20,
    targetPrice30,
    targetPrice50,
    passesPE,
    passesDebt,
    paysDividend,
    defensiveScore,
    valuationStatus,
    recommendation,
    recommendationLabel,
    recommendationReason,
  };
}

export function enrichStocks(
  stocks: StockAsset[],
  aaaBondYieldPct: number,
  maxGrowthCapPct: number,
  growthOverrides: Record<string, number>
): EnrichedStock[] {
  return stocks.map((stock) => {
    const customGrowthOverride = growthOverrides[stock.ticker];
    const graham = computeGrahamMetrics(
      stock,
      aaaBondYieldPct,
      maxGrowthCapPct,
      customGrowthOverride
    );
    return {
      ...stock,
      graham,
      customGrowthOverride,
    };
  });
}
