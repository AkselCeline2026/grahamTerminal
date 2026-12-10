import { EnrichedStock, GrahamMetrics, StockAsset } from '../types/stock';

/**
 * Formule révisée de Benjamin Graham :
 * V = (BPA * (8.5 + 2g) * 4.4) / Y
 * - BPA (EPS) : Bénéfice par action TTM
 * - g : Taux de croissance annuel estimé sur 5 ans (en %, plafonné par sécurité à maxGrowthCapPct, défaut 15%)
 * - Y : Rendement actuel des obligations AAA (en %, défaut 4.8%)
 */
export function computeGrahamMetrics(
  stock: StockAsset,
  aaaBondYieldPct: number,
  maxGrowthCapPct = 15,
  customGrowthPct?: number
): GrahamMetrics {
  const rawGrowth = customGrowthPct !== undefined ? customGrowthPct : stock.growth5yPct;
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
    };
  }

  const intrinsicValue =
    (stock.epsTTM * (8.5 + 2 * gEffective) * 4.4) / aaaBondYieldPct;

  const marginOfSafetyPct = ((intrinsicValue - stock.price) / intrinsicValue) * 100;

  const targetPrice20 = intrinsicValue * 0.8;
  const targetPrice30 = intrinsicValue * 0.7;
  const targetPrice50 = intrinsicValue * 0.5;

  let valuationStatus: GrahamMetrics['valuationStatus'] = 'overvalued';
  if (marginOfSafetyPct >= 20) {
    valuationStatus = 'undervalued';
  } else if (marginOfSafetyPct >= 0) {
    valuationStatus = 'fair';
  }

  return {
    gEffective,
    gWasCapped,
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
