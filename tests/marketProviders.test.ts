import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchFmpBatchQuotes, fetchSingleStockFundamentals, fetchTwelveDataQuotes } from '../src/services/fmpService.ts';
import type { StockAsset } from '../src/types/stock.ts';

function asset(ticker: string): StockAsset {
  return {
    ticker, name: ticker, currency: 'USD', exchange: 'NASDAQ', market: 'US', sector: 'Tech',
    price: 99, dayChangePct: 0, epsTTM: 4, growth5yPct: 0,
    peRatio: 24.75, debtToEquity: 0, dividendYieldPct: 0,
  };
}

test('FMP tries at most eight prioritized symbols if the plan blocks batch quotes', async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: URL) => {
    if (input.pathname.endsWith('/batch-quote')) return new Response(null, { status: 402 });
    const ticker = input.searchParams.get('symbol')!;
    calls.push(ticker);
    return ticker === 'ADBE'
      ? Response.json([{ symbol: 'ADBE', price: 201, timestamp: Math.floor(Date.now() / 1000) }])
      : new Response(null, { status: 402 });
  });
  const result = await fetchFmpBatchQuotes([asset('SMCI'), asset('ADBE'), ...Array.from({ length: 10 }, (_, i) => asset(`TEST${i}`))], 'fixture');
  assert.equal(calls.length, 8);
  assert.deepEqual(calls.slice(0, 2), ['SMCI', 'ADBE']);
  assert.equal(result.updatedCount, 1);
  assert.equal(result.updatedStocks[0].price, 99);
  assert.equal(result.updatedStocks[1].price, 201);
  assert.match(result.warning!, /8 symboles/);
});

test('quarterly reports can supply an estimated TTM when the TTM endpoints are excluded', async (t) => {
  const end = new Date();
  const dates = [0, 1, 2, 3].map((n) => new Date(end.getTime() - (15 + n * 91) * 86_400_000).toISOString().slice(0, 10));
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    if (url.pathname.endsWith('/key-metrics-ttm')) return Response.json([{ symbol: 'ADBE', netDebtToEBITDATTM: 0.6 }]);
    if (url.pathname.endsWith('-ttm')) return new Response(null, { status: 402 });
    const quarterly = url.searchParams.get('period') === 'quarter';
    return Response.json((quarterly ? dates : ['2025-11-30', '2024-11-30', '2023-11-30']).map((date, index) => ({
      date, symbol: 'ADBE', reportedCurrency: 'USD', period: quarterly ? `Q${index + 1}` : 'FY',
      epsDiluted: 3, freeCashFlow: 300, operatingCashFlow: 400,
    })));
  });
  const { financialHistory } = (await fetchSingleStockFundamentals(asset('ADBE'), 'fixture'))!;
  assert.equal(financialHistory?.periods.length, 3);
  assert.equal(financialHistory?.ttmPeriodEnd, dates[0]);
  assert.equal(financialHistory?.trailingEps, 12);
  assert.equal(financialHistory?.operatingCashFlowTTM, 1600);
  assert.match(financialHistory?.reference ?? '', /Estimation/);
});

test('Twelve Data uses a single bounded batch and refuses potentially mismatched currencies', async (t) => {
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    requests.push(url.searchParams.get('symbol')!);
    const timestamp = Math.floor(Date.now() / 1000);
    return Response.json({
      SMCI: { symbol: 'SMCI', currency: 'USD', timestamp, close: '22.94', percent_change: '-3.5' },
      ADBE: { symbol: 'ADBE', currency: 'EUR', timestamp, close: '201' },
    });
  });
  const stocks = [asset('SMCI'), asset('ADBE'), ...Array.from({ length: 8 }, (_, i) => asset(`TEST${i}`))];
  const result = await fetchTwelveDataQuotes(stocks, 'fixture');
  assert.equal(requests[0].split(',').length, 8);
  assert.equal(result.updatedCount, 1);
  assert.equal(result.updatedStocks[0].price, 22.94);
  assert.equal(result.updatedStocks[0].quoteSource, 'Twelve Data');
  assert.equal(result.updatedStocks[1].price, 99);
  const rateLimited = await fetchTwelveDataQuotes(stocks, 'fixture');
  assert.match(rateLimited.error!, /une minute/);
  assert.equal(requests.length, 1);
});
