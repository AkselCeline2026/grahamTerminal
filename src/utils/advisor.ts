import type { EnrichedStock } from '../types/stock';
import { DAY_MS, localToday, portfolioDate } from './dates';

export interface Holding {
  ticker: string;
  account: 'CTO' | 'PEA';
  valueEur: number;
  valuedOn?: string;
  quantity?: number;
  isin?: string;
}

export interface AdvisorState {
  horizon: 'UNDER_3' | 'THREE_TO_FIVE' | 'OVER_5';
  account: Holding['account'];
  budgetEur: number;
  maxHoldingPct: number;
  maxSectorPct: number;
  stressPct: number;
  holdings: Holding[];
}

export const PORTFOLIO_TICKER = /^[A-Z0-9.^=-]{1,20}$/;
export const PORTFOLIO_ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

export const DEFAULT_ADVISOR_STATE: AdvisorState = {
  horizon: 'UNDER_3',
  account: 'CTO',
  budgetEur: 0,
  maxHoldingPct: 10,
  maxSectorPct: 30,
  stressPct: 30,
  holdings: [],
};

export function cleanNumber(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}

export function loadAdvisorState(storageKey: string): AdvisorState {
  try {
    const saved: Partial<AdvisorState> | null = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (!saved) return DEFAULT_ADVISOR_STATE;
    return {
      horizon: saved.horizon === 'THREE_TO_FIVE' || saved.horizon === 'OVER_5' ? saved.horizon : 'UNDER_3',
      account: saved.account === 'PEA' ? 'PEA' : 'CTO',
      budgetEur: cleanNumber(saved.budgetEur, 0, 1e9, 0),
      maxHoldingPct: cleanNumber(saved.maxHoldingPct, 1, 100, 10),
      maxSectorPct: cleanNumber(saved.maxSectorPct, 1, 100, 30),
      stressPct: cleanNumber(saved.stressPct, 1, 100, 30),
      holdings: Array.isArray(saved.holdings) ? saved.holdings.filter((entry) =>
        entry && typeof entry.ticker === 'string' && PORTFOLIO_TICKER.test(entry.ticker) &&
        (entry.account === 'PEA' || entry.account === 'CTO') &&
        cleanNumber(entry.valueEur, 0.01, 1e9, 0) > 0
      ).map((entry) => ({ ...entry, valuedOn: portfolioDate(entry.valuedOn) })) : [],
    };
  } catch {
    return DEFAULT_ADVISOR_STATE;
  }
}

export function holdingValuationStatus(holding: Holding): 'recent' | 'stale' | 'unknown' {
  const date = portfolioDate(holding.valuedOn);
  if (!date) return 'unknown';
  const days = (Date.parse(localToday()) - Date.parse(date)) / DAY_MS;
  return days > 7 ? 'stale' : 'recent';
}

export function portfolioExposure(holdings: Holding[], stocks: EnrichedStock[]) {
  const sectorsByTicker = new Map(stocks.map((stock) => [stock.ticker.toUpperCase(), stock.sector]));
  const byTicker = new Map<string, number>();
  const bySector = new Map<string, number>();
  let total = 0;
  for (const { ticker, valueEur } of holdings) {
    const sector = sectorsByTicker.get(ticker) ?? 'Autres titres / ETF';
    byTicker.set(ticker, (byTicker.get(ticker) ?? 0) + valueEur);
    bySector.set(sector, (bySector.get(sector) ?? 0) + valueEur);
    total += valueEur;
  }
  return { total, byTicker, bySector };
}

export function simulateAllocation(
  stock: EnrichedStock,
  state: AdvisorState,
  exposure: ReturnType<typeof portfolioExposure>
) {
  const totalWithBudget = exposure.total + state.budgetEur;
  const currentHolding = exposure.byTicker.get(stock.ticker.toUpperCase()) ?? 0;
  const currentSector = exposure.bySector.get(stock.sector) ?? 0;
  const eligible = state.account !== 'PEA' || stock.peaEligible === true;
  const remainingForHolding = totalWithBudget * state.maxHoldingPct / 100 - currentHolding;
  const remainingForSector = totalWithBudget * state.maxSectorPct / 100 - currentSector;
  const maxAmount = eligible ? Math.max(0, Math.min(state.budgetEur, remainingForHolding, remainingForSector)) : 0;
  return {
    eligible,
    maxAmount,
    stressLoss: maxAmount * state.stressPct / 100,
    existingWeight: exposure.total > 0 ? currentHolding / exposure.total * 100 : 0,
    projectedWeight: totalWithBudget > 0 ? (currentHolding + maxAmount) / totalWithBudget * 100 : 0,
    projectedSectorWeight: totalWithBudget > 0 ? (currentSector + maxAmount) / totalWithBudget * 100 : 0,
  };
}

export function shortlist(stocks: EnrichedStock[], account: Holding['account']): EnrichedStock[] {
  return stocks
    .filter((stock) => !stock.graham.provisional &&
      (stock.graham.recommendation === 'STRONG_BUY' || stock.graham.recommendation === 'BUY') &&
      (account !== 'PEA' || stock.peaEligible === true))
    .sort((a, b) => (
      Number(b.graham.recommendation === 'STRONG_BUY') - Number(a.graham.recommendation === 'STRONG_BUY') ||
      (b.graham.conservativeMarginPct ?? 0) - (a.graham.conservativeMarginPct ?? 0)
    ));
}
