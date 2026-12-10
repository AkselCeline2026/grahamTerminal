import assert from 'node:assert/strict';
import test from 'node:test';
import type { EnrichedStock, StockAsset } from '../src/types/stock.ts';
import { DEFAULT_ADVISOR_STATE, portfolioExposure, shortlist, simulateAllocation } from '../src/utils/advisor.ts';
import { computeGrahamMetrics } from '../src/utils/graham.ts';
import { parseMarketImport } from '../src/utils/marketImport.ts';

const sample: StockAsset = {
  ticker: 'EXAMPLE', name: 'Example', market: 'US', exchange: 'NASDAQ', currency: 'USD',
  sector: 'Tech', price: 180, dayChangePct: 0, epsTTM: 6, growth5yPct: 0,
  peRatio: 30, debtToEquity: 0.1, dividendYieldPct: 0,
};
const fullyEnriched = (stock: StockAsset): EnrichedStock => ({ ...stock, graham: computeGrahamMetrics(stock, 6.08) });

test('a budget already earmarked as cash contributes to sector and title concentration limits', () => {
  const stock = fullyEnriched(sample);
  const existing = portfolioExposure([
    { ticker: stock.ticker, account: 'CTO', valueEur: 600 },
    { ticker: 'ETF', account: 'PEA', valueEur: 4900 },
  ], [stock]);
  const result = simulateAllocation(stock, { ...DEFAULT_ADVISOR_STATE, budgetEur: 1500 }, existing);
  assert.equal(result.maxAmount, 100);
  assert.equal(result.stressLoss, 30);
  assert.equal(result.projectedWeight, 10);
  assert.equal(simulateAllocation(stock, {
    ...DEFAULT_ADVISOR_STATE, budgetEur: 1500, maxSectorPct: 5,
  }, existing).maxAmount, 0);
});

test('the PEA view blocks titles with missing eligibility and the shortlist excludes provisional data', () => {
  const stock = fullyEnriched(sample);
  const suggested = { ...stock, graham: { ...stock.graham, provisional: false, recommendation: 'STRONG_BUY' as const } };
  const existing = portfolioExposure([], [stock]);
  assert.equal(simulateAllocation(stock, { ...DEFAULT_ADVISOR_STATE, account: 'PEA' }, existing).eligible, false);
  assert.deepEqual(shortlist([suggested], 'PEA'), []);
  assert.deepEqual(shortlist([stock], 'CTO'), []);
  assert.deepEqual(shortlist([suggested], 'CTO'), [suggested]);
});

test('local market import checks date and currency without assigning a live quote', () => {
  const row = { ticker: 'example', currency: 'USD', price: 21, quoteDate: new Date().toISOString().slice(0, 10) };
  const parsed = parseMarketImport(JSON.stringify([row]), [sample]);
  assert.equal(parsed.EXAMPLE.price, 21);
  assert.equal(parsed.EXAMPLE.quoteSource, 'Import local');
  assert.equal(parsed.EXAMPLE.isLive, false);
  assert.throws(() => parseMarketImport(JSON.stringify([{ ...row, currency: 'EUR' }]), [sample]), /Devise attendue/);
  assert.throws(() => parseMarketImport(JSON.stringify([{ ...row, quoteDate: '2023-02-31' }]), [sample]), /date du cours/);
});

test('recent imported fundamentals permit a signal after all quality checks pass', () => {
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const periods = [1, 2, 3].map((year) => ({
    date: `${now.getUTCFullYear() - year}-12-31`, dilutedEps: 6, freeCashFlow: 1e9,
  }));
  const row = {
    ticker: sample.ticker, currency: sample.currency, price: 15, quoteDate: day,
    financialHistory: { checkedAt: day, ttmPeriodEnd: day, reference: 'Rapport annuel de test', trailingEps: 6,
      operatingCashFlowTTM: 1e9, netDebtToEbitda: 0.4, periods },
  };
  const patch = parseMarketImport(JSON.stringify([row]), [sample])[sample.ticker];
  const metrics = computeGrahamMetrics({ ...sample, ...patch }, 6.08);
  assert.equal(metrics.recommendationLabel, 'Fortement acheter');
});
