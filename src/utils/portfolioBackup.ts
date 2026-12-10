import { portfolioDate } from './dates';
import { cleanNumber, PORTFOLIO_ISIN, PORTFOLIO_TICKER, type AdvisorState, type Holding } from './advisor';

const FORMAT = 'graham-terminal-portfolio';
const VERSION = 1;

export function createPortfolioBackup(portfolio: AdvisorState): string {
  const { account, horizon, budgetEur, maxHoldingPct, maxSectorPct, stressPct, holdings } = portfolio;
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    portfolio: {
      account, horizon, budgetEur, maxHoldingPct, maxSectorPct, stressPct,
      holdings: holdings.map(({ ticker, account, valueEur, isin, quantity, valuedOn }) => ({
        ticker, account, valueEur, isin, quantity, valuedOn,
      })),
    },
  }, null, 2);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function readHolding(input: unknown, index: number): Holding {
  const row = asRecord(input);
  const ticker = row?.ticker;
  const account = row?.account;
  const isin = row?.isin;
  const quantity = row?.quantity;
  const valuedOn = portfolioDate(row?.valuedOn);
  const valueEur = cleanNumber(row?.valueEur, 0.01, 1e9, NaN);
  if (typeof ticker !== 'string' || !PORTFOLIO_TICKER.test(ticker) || (account !== 'CTO' && account !== 'PEA') ||
      Number.isNaN(valueEur) || (row?.valuedOn !== undefined && !valuedOn) ||
      (isin !== undefined && (typeof isin !== 'string' || !PORTFOLIO_ISIN.test(isin))) ||
      (quantity !== undefined && !(cleanNumber(quantity, Number.MIN_VALUE, 1e12, 0) > 0))) {
    throw new Error(`La position n°${index + 1} contient des données invalides.`);
  }
  return { ticker, account, valueEur, ...(valuedOn && { valuedOn }), ...(typeof isin === 'string' && { isin }), ...(typeof quantity === 'number' && { quantity }) };
}

export function parsePortfolioBackup(text: string): AdvisorState {
  let payload: unknown;
  try {
    payload = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('La sauvegarde doit être un fichier JSON valide.');
  }
  const envelope = asRecord(payload);
  if (envelope?.format !== FORMAT || envelope.version !== VERSION) {
    throw new Error('Ce fichier ne correspond pas à une version de sauvegarde reconnue par GrahamTerminal.');
  }
  const portfolio = asRecord(envelope.portfolio);
  const account = portfolio?.account;
  const horizon = portfolio?.horizon;
  const budgetEur = cleanNumber(portfolio?.budgetEur, 0, 1e9, NaN);
  const maxHoldingPct = cleanNumber(portfolio?.maxHoldingPct, 1, 100, NaN);
  const maxSectorPct = cleanNumber(portfolio?.maxSectorPct, 1, 100, NaN);
  const stressPct = cleanNumber(portfolio?.stressPct, 1, 100, NaN);
  if ((account !== 'CTO' && account !== 'PEA') || (horizon !== 'UNDER_3' && horizon !== 'THREE_TO_FIVE' && horizon !== 'OVER_5') ||
      [budgetEur, maxHoldingPct, maxSectorPct, stressPct].some(Number.isNaN) ||
      !Array.isArray(portfolio?.holdings) || portfolio.holdings.length > 2000) {
    throw new Error('Le profil ou la liste des positions de cette sauvegarde est invalide.');
  }
  const holdings = portfolio.holdings.map(readHolding);
  if (new Set(holdings.map(({ account, ticker }) => `${account}:${ticker}`)).size !== holdings.length) {
    throw new Error('La sauvegarde contient plusieurs lignes pour un même titre et compte.');
  }
  return { account, horizon, budgetEur, maxHoldingPct, maxSectorPct, stressPct, holdings };
}
