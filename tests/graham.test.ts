import assert from 'node:assert/strict';
import test from 'node:test';
import type { StockAsset } from '../src/types/stock.ts';
import { computeGrahamMetrics } from '../src/utils/graham.ts';

const today = Date.parse('2026-12-10T18:00:00Z');
const checkedAt = new Date(today).toISOString();
const healthy: StockAsset = {
  ticker: 'EXAMPLE',
  name: 'Example',
  market: 'US',
  exchange: 'NASDAQ',
  currency: 'USD',
  sector: 'Tech',
  price: 18,
  epsTTM: 6,
  quoteEpsTTM: 6,
  growth5yPct: 11.7,
  dayChangePct: 0,
  peRatio: 3,
  debtToEquity: 0.3,
  dividendYieldPct: 0,
  marketPriceAt: checkedAt,
  financialHistory: {
    checkedAt,
    ttmPeriodEnd: '2026-09-30',
    source: 'Yahoo Finance',
    periods: [
      { date: '2026-09-30', dilutedEps: 6, freeCashFlow: 1e9 },
      { date: '2025-09-30', dilutedEps: 5.5, freeCashFlow: 9e8 },
      { date: '2024-09-30', dilutedEps: 4.5, freeCashFlow: 7e8 },
    ],
    trailingEps: 6,
    operatingCashFlowTTM: 1e9,
    netDebtToEbitda: 0.6,
  },
};

const evaluate = (asset: StockAsset, customGrowth?: number) =>
  computeGrahamMetrics(asset, 6.08, 12, customGrowth, today);

test('a verified stock earns the label at the 30% conservative discount threshold', () => {
  const metrics = evaluate(healthy);
  assert.equal(metrics.valuationEps, 5.5);
  assert.equal(metrics.gEffective, 5);
  assert.equal(metrics.recommendationLabel, 'Fortement acheter');
  assert.equal(evaluate({ ...healthy, price: metrics.strongBuyPrice! }).recommendation, 'STRONG_BUY');
  assert.equal(evaluate({ ...healthy, price: metrics.strongBuyPrice! + 0.01 }).recommendation, 'BUY');
});

test('a manual growth override cannot change the conservative discount or top-tier price', () => {
  const pessimistic = evaluate(healthy, 0);
  const optimistic = evaluate(healthy, 30);
  assert.equal(pessimistic.conservativeValue, optimistic.conservativeValue);
  assert.equal(pessimistic.strongBuyPrice, optimistic.strongBuyPrice);
  assert.ok(optimistic.intrinsicValue! > pessimistic.intrinsicValue!);
});

test('reference or stale quotes cannot qualify, even with a deep theoretical discount', () => {
  const provisional = evaluate({ ...healthy, financialHistory: undefined });
  assert.equal(provisional.gEffective, 0);
  assert.equal(provisional.recommendationLabel, 'À vérifier');
  assert.equal(evaluate({ ...healthy, marketPriceAt: '2026-11-30' }).strongBuyPrice, null);
  const nonconsecutive = structuredClone(healthy);
  nonconsecutive.financialHistory!.periods[2].date = '2023-09-30';
  assert.equal(evaluate(nonconsecutive).recommendationLabel, 'À vérifier');
});

test('one-off earnings, missing cash flow, leverage and split inconsistencies do not create a strong buy', () => {
  const oneOff = structuredClone(healthy);
  oneOff.financialHistory!.periods[0].dilutedEps = 60;
  oneOff.quoteEpsTTM = 60;
  oneOff.financialHistory!.trailingEps = 60;
  assert.equal(evaluate(oneOff).valuationEps, 5.5);

  for (const change of [
    { operatingCashFlowTTM: -1e8 },
    { netDebtToEbitda: 3 },
    { trailingEps: 48 },
    { periods: healthy.financialHistory!.periods.map((period) => ({ ...period, freeCashFlow: null })) },
  ]) {
    const metrics = evaluate({
      ...healthy,
      financialHistory: { ...healthy.financialHistory!, ...change },
    });
    assert.equal(metrics.recommendation, 'RISKY');
    assert.equal(metrics.strongBuyPrice, null);
  }
});

test('financial firms and real estate use the sector-analysis status', () => {
  for (const sector of ['Finance', 'Immobilier'] as const) {
    const metrics = evaluate({ ...healthy, sector });
    assert.equal(metrics.recommendationLabel, 'Analyse sectorielle');
    assert.equal(metrics.conservativeValue, null);
  }
});

test('a recent download cannot revive old or undated trailing financials', () => {
  for (const ttmPeriodEnd of [undefined, '2026-06-01', '2026-12-11', '2026-09-31']) {
    const metrics = evaluate({ ...healthy, financialHistory: { ...healthy.financialHistory!, ttmPeriodEnd } });
    assert.equal(metrics.recommendationLabel, 'À vérifier');
    assert.equal(metrics.strongBuyPrice, null);
    assert.equal(metrics.conservativeValue, null);
  }
  const boundary = new Date(today - 180 * 86_400_000);
  const oldAnnualYears = healthy.financialHistory!.periods.map((period) => ({
    ...period, date: period.date.replace(/^\d{4}/, (year) => String(Number(year) - 1)),
  }));
  const withEnd = (end: Date) => evaluate({ ...healthy, financialHistory: {
    ...healthy.financialHistory!, periods: oldAnnualYears, ttmPeriodEnd: end.toISOString().slice(0, 10),
  } });
  // Day-only reports are evaluated from the start of their reported close date.
  const inside = new Date(boundary.getTime() + 86_400_000);
  assert.equal(withEnd(inside).recommendation, 'STRONG_BUY');
  assert.equal(withEnd(new Date(boundary.getTime() - 86_400_000)).provisional, true);
});
