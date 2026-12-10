import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_ADVISOR_STATE, holdingValuationStatus, type AdvisorState } from '../src/utils/advisor.ts';
import { holdingsFromPreview, parseBrokerTables, parseStatementPages } from '../src/utils/brokerImport.ts';
import { createPortfolioBackup, parsePortfolioBackup } from '../src/utils/portfolioBackup.ts';

const header = 'Action,Time,ISIN,Ticker,Name,No. of shares,Total (EUR),ID';

test('Trading 212 quantities are deduplicated and buys minus sells never become an EUR valuation', () => {
  const opening = 'Market buy,2025-01-03 14:31:00,US00724F1012,ADBE,"Adobe, Inc.",2.75,1000,a';
  const sale = 'Limit sell,2025-01-10 14:32:00,US00724F1012,ADBE,"Adobe, Inc.",0.75,320,b';
  const result = parseBrokerTables([
    [header, sale, opening].join('\r\n'),
    [header, opening, 'Dividend,2025-02-01 09:00:00,US00724F1012,ADBE,Adobe,0,1,c'].join('\n'),
  ], 'CTO');
  assert.deepEqual(result.positions, [{
    ticker: 'ADBE', name: 'Adobe, Inc.', isin: 'US00724F1012', quantity: 2, valuation: '',
  }]);
  assert.throws(() => holdingsFromPreview(result.positions, 'CTO'), /valorisation/);
  assert.throws(() => parseBrokerTables([[header, sale].join('\n')], 'CTO'), /achats antérieurs/);
});

test('a closing and opening corporate-action pair can reconcile a split', () => {
  const text = [
    header,
    'Market buy,2025-01-03 14:31:00,US00724F1012,ADBE,Adobe,2,1000,a',
    'Stock split close,2025-01-10 14:32:00,US00724F1012,ADBE,Adobe,2,0,b',
    'Stock split open,2025-01-10 14:33:00,US00724F1012,ADBE,Adobe,4,0,c',
  ].join('\n');
  assert.equal(parseBrokerTables([text], 'CTO').positions[0].quantity, 4);
  assert.throws(() => parseBrokerTables([text.replace('Stock split open', 'Unsupported transfer')], 'CTO'), /opération sur titres/);
});

test('BoursoBank position tables retain fractional quantities and ignore cash totals', () => {
  const text = 'Code ISIN;Libellé;Quantité;Valorisation EUR;Date de valorisation\nFR0000120271;TotalEnergies;4,5;1 234,56;08/12/2025\n;Total portefeuille;;1 234,56;';
  const result = parseBrokerTables([text], 'PEA');
  assert.deepEqual(holdingsFromPreview(result.positions, 'PEA'), [{
    ticker: 'FR0000120271', isin: 'FR0000120271', quantity: 4.5, valueEur: 1234.56, account: 'PEA', valuedOn: '2025-12-08',
  }]);
  const usd = parseBrokerTables(['Ticker\tQuantité\tValorisation\tDevise\nADBE\t1\t403.64\tUSD'], 'CTO');
  assert.equal(usd.positions[0].valuation, '');
});

test('a PDF monetary column is used only when EUR is explicit and a known table header is present', () => {
  const rows = [
    [{ x: 25, text: 'ISIN' }, { x: 145, text: 'Quantité' }, { x: 220, text: 'Valorisation EUR' }],
    [{ x: 25, text: 'FR0000120271' }, { x: 146, text: '4,5' }, { x: 224, text: '1 234,56' }],
  ];
  const quoted = parseStatementPages([rows]);
  assert.equal(quoted.positions[0].valuation, '1234.56');
  assert.equal(quoted.positions[0].quantity, 4.5);
  assert.equal(parseStatementPages([[rows[1]]]).positions[0].valuation, '');
  assert.equal(parseStatementPages([rows.map((row) => row.map((cell) => ({ ...cell, text: cell.text.replace(' EUR', '') })))]).positions[0].valuation, '');
});

test('a versioned backup preserves the two accounts and profile, without unrelated private settings', () => {
  const state: AdvisorState = {
    ...DEFAULT_ADVISOR_STATE, account: 'PEA', budgetEur: 850, horizon: 'OVER_5',
    holdings: [
      { ticker: 'ADBE', account: 'CTO', valueEur: 720, valuedOn: '2025-12-08', isin: 'US00724F1012', quantity: 2 },
      { ticker: 'TTE.PA', account: 'PEA', valueEur: 530 },
    ],
  };
  Object.assign(state, { fmpApiKey: 'secret-fixture', importedDocument: 'not a portfolio field' });
  const backup = createPortfolioBackup(state);
  assert.doesNotMatch(backup, /secret-fixture|importedDocument/);
  const restored = parsePortfolioBackup(backup);
  assert.deepEqual(restored.holdings, state.holdings);
  assert.equal(restored.account, 'PEA');
  assert.equal(restored.budgetEur, 850);
  assert.throws(() => parsePortfolioBackup(backup.replace('"version": 1', '"version": 2')), /version/);
  assert.throws(() => parsePortfolioBackup(backup.replace('"valueEur": 720', '"valueEur": -10')), /position/);
  assert.throws(() => parsePortfolioBackup(createPortfolioBackup({
    ...state, holdings: [state.holdings[0], state.holdings[0]],
  })), /plusieurs lignes/);
});

test('an undated legacy position is retained and a new broker import requires a valid valuation date', () => {
  const legacy = { ticker: 'ADBE', account: 'CTO' as const, valueEur: 720 };
  assert.equal(holdingValuationStatus(legacy), 'unknown');
  assert.equal(holdingValuationStatus({ ...legacy, valuedOn: '2024-12-31' }), 'stale');
  const row = { ticker: 'ADBE', valuation: '720' };
  assert.throws(() => holdingsFromPreview([row], 'CTO'), /date de valorisation/);
  assert.throws(() => holdingsFromPreview([{ ...row, valuedOn: '2025-02-31' }], 'CTO'), /date de valorisation/);
  assert.throws(() => parsePortfolioBackup(createPortfolioBackup({
    ...DEFAULT_ADVISOR_STATE, holdings: [{ ...legacy, valuedOn: '2100-01-01' }],
  })), /position/);
});
