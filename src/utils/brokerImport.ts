import { PORTFOLIO_ISIN, PORTFOLIO_TICKER, type Holding } from './advisor';
import type { EnrichedStock } from '../types/stock';
import { portfolioDate } from './dates';

export interface BrokerPosition {
  ticker: string;
  name?: string;
  isin?: string;
  quantity?: number;
  valuation: string;
  valuedOn?: string;
  reference?: string;
}

export interface BrokerPreview {
  positions: BrokerPosition[];
  warnings: string[];
}

interface DelimitedTable {
  headers: string[];
  rows: string[][];
}

const normalize = (text: string) => text.trim().toLowerCase().normalize('NFD')
  .replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();

const column = (headers: string[], aliases: string[]) => headers.findIndex((header) => aliases.includes(header));

function parseSeparated(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let closedQuote = false;
  const endCell = () => {
    row.push(cell.trim());
    cell = '';
    closedQuote = false;
  };
  const endRow = () => {
    endCell();
    if (row.some(Boolean)) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
        closedQuote = true;
      } else cell += char;
    } else if (char === separator) {
      endCell();
    } else if (char === '\r' || char === '\n') {
      endRow();
      if (char === '\r' && text[i + 1] === '\n') i++;
    } else if (char === '"' && !cell.trim() && !closedQuote) {
      cell = '';
      quoted = true;
    } else if (!closedQuote || !char.trim()) {
      cell += char;
    } else throw new Error('Le fichier contient une cellule CSV mal fermée.');
  }
  if (quoted) throw new Error('Le fichier contient une cellule CSV incomplète.');
  endRow();
  return rows;
}

function tableFrom(text: string): DelimitedTable {
  const clean = text.replace(/^\uFEFF/, '').trimStart();
  const firstLine = clean.split(/\r?\n/, 1)[0];
  const separator = ['\t', ';', ','].find((candidate) => parseSeparated(firstLine, candidate)[0]?.length > 1);
  if (!separator) throw new Error('Colonnes introuvables. Fournis un CSV ou colle un tableau avec ses en-têtes.');
  const [header, ...rows] = parseSeparated(clean, separator);
  if (!rows.length) throw new Error('Le tableau est vide.');
  if (rows.some((row) => row.length !== header.length)) {
    throw new Error('Les colonnes ne sont pas alignées. Vérifie le séparateur et les guillemets du fichier.');
  }
  return { headers: header.map(normalize), rows };
}

export function readBrokerNumber(value: string): number | null {
  const compact = value.trim().replace(/(?:EUR|€)/gi, '').replace(/[\s\u00a0\u202f]/g, '');
  if (!compact || !/^[+-]?[\d.,]+$/.test(compact)) return null;
  let input = compact;
  const lastComma = input.lastIndexOf(',');
  const lastDot = input.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    const group = lastComma > lastDot ? '.' : ',';
    const decimal = lastComma > lastDot ? ',' : '.';
    const [whole, fraction, ...extra] = input.split(decimal);
    if (!fraction || extra.length || !/^\d+$/.test(fraction) ||
        !/^[+-]?\d{1,3}(?:[.,]\d{3})+$/.test(whole)) return null;
    input = `${whole.replaceAll(group, '')}.${fraction}`;
  } else input = input.replace(',', '.');
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(input)) return null;
  const number = Number(input);
  return Number.isFinite(number) ? number : null;
}

function identifier(ticker: string, isin: string) {
  const cleanTicker = ticker.toUpperCase();
  const cleanIsin = isin.toUpperCase();
  return {
    ticker: PORTFOLIO_TICKER.test(cleanTicker) ? cleanTicker : PORTFOLIO_ISIN.test(cleanIsin) ? cleanIsin : '',
    isin: PORTFOLIO_ISIN.test(cleanIsin) ? cleanIsin : undefined,
  };
}

function snapshot(table: DelimitedTable): BrokerPreview {
  const { headers, rows } = table;
  const tickerCol = column(headers, ['ticker', 'symbole', 'symbol', 'mnemonique', 'code mnemo']);
  const isinCol = column(headers, ['isin', 'code isin']);
  const nameCol = column(headers, ['nom', 'name', 'instrument', 'libelle', 'valeur']);
  const qtyCol = column(headers, ['quantite', 'nombre de titres', 'no of shares', 'quantity']);
  const eurCol = column(headers, ['valorisation eur', 'valeur eur', 'value eur', 'market value eur', 'valorisation en eur', 'contre valeur eur', 'montant eur']);
  const valuationCol = eurCol >= 0 ? eurCol : column(headers, ['valorisation', 'valeur actuelle', 'market value', 'valeur de marche']);
  const dateCol = column(headers, ['date de valorisation', 'date valorisation', 'date du cours', 'valuation date']);
  const currencyCol = column(headers, ['devise', 'currency', 'devise de valorisation', 'currency market value']);
  if (tickerCol < 0 && isinCol < 0) throw new Error('Ajoute une colonne Ticker ou ISIN au tableau des positions.');
  if (valuationCol < 0 && qtyCol < 0) throw new Error('Ajoute une colonne Valorisation EUR ou Quantité.');
  const positions: BrokerPosition[] = [];
  const warnings: string[] = [];
  for (const [index, row] of rows.entries()) {
    const { ticker, isin } = identifier(row[tickerCol] ?? '', row[isinCol] ?? '');
    const name = normalize(row[nameCol] ?? '');
    if (!isin && (['TOTAL', 'CASH', 'ESPECES', 'LIQUIDITES'].includes(ticker) ||
        /^(?:total|total portefeuille|especes|cash|liquidites)$/.test(name))) continue;
    if (!ticker) {
      warnings.push(`Ligne ${index + 2} : ticker ou ISIN absent. Vérifie le relevé.`);
      continue;
    }
    const raw = row[valuationCol] ?? '';
    const isEur = eurCol >= 0 || /^(eur|€)$/i.test(row[currencyCol] ?? '') || /€|\bEUR\b/i.test(raw);
    const value = isEur ? readBrokerNumber(raw) : null;
    const quantity = readBrokerNumber(row[qtyCol] ?? '');
    const rawDate = row[dateCol] ?? '';
    const frDate = /^(\d{2})[/.](\d{2})[/.](\d{4})$/.exec(rawDate);
    const valuedOn = isEur && value !== null && value > 0
      ? portfolioDate(frDate ? `${frDate[3]}-${frDate[2]}-${frDate[1]}` : rawDate)
      : undefined;
    positions.push({
      ticker, isin, name: row[nameCol], valuation: value !== null && value > 0 ? String(value) : '',
      ...(valuedOn && { valuedOn }),
      quantity: quantity !== null && quantity > 0 ? quantity : undefined,
    });
  }
  if (!positions.length) throw new Error('Aucun titre identifiable dans le tableau.');
  if (positions.some((position) => !position.valuation)) {
    warnings.push('Complète les valorisations en euros qui ne sont pas identifiées dans le fichier.');
  }
  return { positions, warnings };
}

interface Trade {
  security: BrokerPosition;
  time: number;
  quantityChange: number;
}

function tradingHistory(tables: DelimitedTable[]): BrokerPreview {
  const trades: Trade[] = [];
  const seen = new Map<string, string>();
  let ignored = 0;
  for (const { headers, rows } of tables) {
    const actionCol = column(headers, ['action', 'operation']);
    const timeCol = column(headers, ['time', 'date', 'heure', 'date et heure']);
    const tickerCol = column(headers, ['ticker', 'symbole', 'symbol']);
    const isinCol = column(headers, ['isin', 'code isin']);
    const qtyCol = column(headers, ['no of shares', 'number of shares', 'quantite', 'nombre d actions', 'nombre de titres']);
    const nameCol = column(headers, ['name', 'nom', 'libelle']);
    const idCol = column(headers, ['id', 'order id', 'identifiant']);
    if (actionCol < 0 || timeCol < 0 || qtyCol < 0 || (tickerCol < 0 && isinCol < 0)) {
      throw new Error('Export Trading 212 incomplet. Sélectionne les ordres dans l’historique du compte Invest.');
    }

    for (const row of rows) {
      const action = normalize(row[actionCol]);
      const bought = /(?:^| )buy$|^achat(?: |$)|^stock split open$/.test(action);
      const sold = /(?:^| )sell$|^vente(?: |$)|^stock split close$/.test(action);
      if (!bought && !sold) {
        const quantity = readBrokerNumber(row[qtyCol] ?? '');
        if (quantity && !/dividend|dividende|interest|interet/.test(action)) {
          throw new Error('Une opération sur titres du fichier ne peut pas être reconstituée. Utilise un relevé de positions pour cet import.');
        }
        ignored++;
        continue;
      }

      const quantity = readBrokerNumber(row[qtyCol] ?? '');
      const time = Date.parse(row[timeCol].replace(' ', 'T'));
      const { ticker, isin } = identifier(row[tickerCol] ?? '', row[isinCol] ?? '');
      if (!ticker || quantity === null || !quantity || Math.abs(quantity) > 1e12 || !Number.isFinite(time)) {
        throw new Error('Un ordre Trading 212 a un titre, une date ou une quantité illisible.');
      }
      const quantityChange = (bought ? 1 : -1) * Math.abs(quantity);
      const id = row[idCol] ?? '';
      if (id) {
        const signature = JSON.stringify([isin ?? ticker, time, quantityChange]);
        const previous = seen.get(id);
        if (previous === signature) continue;
        if (previous !== undefined) throw new Error('Un identifiant d’ordre Trading 212 contient des opérations incompatibles.');
        seen.set(id, signature);
      }
      trades.push({ security: { ticker, isin, name: row[nameCol], valuation: '' }, time, quantityChange });
    }
  }

  if (!trades.length) throw new Error('Aucun ordre d’achat ou de vente exploitable dans cet export.');
  const totals = new Map<string, BrokerPosition & { quantity: number }>();
  for (const trade of trades.sort((a, b) => a.time - b.time)) {
    const key = trade.security.isin ?? trade.security.ticker;
    const previous = totals.get(key)?.quantity ?? 0;
    const quantity = previous + trade.quantityChange;
    if (quantity < -1e-8) throw new Error('Une vente dépasse le nombre de titres disponibles. Ajoute les exports qui couvrent les achats antérieurs.');
    totals.set(key, { ...trade.security, quantity });
  }
  const positions = [...totals.values()].filter((row) => row.quantity > 1e-8)
    .map((row) => ({ ...row, quantity: Number(row.quantity.toPrecision(12)) }));
  if (!positions.length) throw new Error('L’historique importé ne contient aucune position ouverte.');
  return {
    positions,
    warnings: [
      'Vérifie les quantités avec le courtier. Un historique partiel peut omettre des positions antérieures.',
      'Le CSV contient les transactions. Les montants des achats ne sont pas utilisés comme valorisation actuelle.',
      ...(ignored ? [`${ignored} mouvement(s) hors achats et ventes écarté(s).`] : []),
    ],
  };
}

export function parseBrokerTables(texts: string[], account: Holding['account']): BrokerPreview {
  const tables = texts.map(tableFrom);
  const isHistory = tables.some(({ headers }) => column(headers, ['action', 'operation']) >= 0);
  if (isHistory && account !== 'CTO') throw new Error('Pour le PEA, utilise un relevé de positions plutôt qu’un historique des opérations.');
  if (isHistory) return tradingHistory(tables);
  if (tables.length !== 1) throw new Error('Importe un seul relevé de positions à la fois.');
  return snapshot(tables[0]);
}

export function suggestBrokerValues(preview: BrokerPreview, stocks: EnrichedStock[]): BrokerPreview {
  const available = new Map(stocks.filter((stock) =>
    stock.currency === 'EUR' && stock.quoteSource && stock.marketPriceAt &&
    Date.now() >= Date.parse(stock.marketPriceAt) && Date.now() - Date.parse(stock.marketPriceAt) <= 7 * 86_400_000
  ).map((stock) => [stock.ticker, stock]));
  return {
    ...preview,
    positions: preview.positions.map((position) => {
      const quote = available.get(position.ticker);
      if (!quote || position.valuation || !position.quantity) return position;
      return {
        ...position,
        valuation: (quote.price * position.quantity).toFixed(2),
        valuedOn: portfolioDate(quote.marketPriceAt!.slice(0, 10)),
        reference: `Cours EUR du ${quote.marketPriceAt!.slice(0, 10)} × quantité importée`,
      };
    }),
  };
}

export function holdingsFromPreview(positions: BrokerPosition[], account: Holding['account']): Holding[] {
  const seen = new Set<string>();
  return positions.map(({ ticker: input, valuation, isin, quantity, valuedOn: rawDate }, index) => {
    const ticker = input.trim().toUpperCase();
    const valueEur = readBrokerNumber(valuation);
    if (!PORTFOLIO_TICKER.test(ticker) || valueEur === null || valueEur < 0.01 || valueEur > 1e9) {
      throw new Error(`Ligne ${index + 1} : indique un ticker ou ISIN et une valorisation valide en euros.`);
    }
    const valuedOn = portfolioDate(rawDate);
    if (!valuedOn) throw new Error(`Ligne ${index + 1} : indique la date de valorisation du titre.`);
    if (seen.has(ticker)) throw new Error(`Vérifie les identifiants : ${ticker} apparaît sur plusieurs lignes.`);
    seen.add(ticker);
    return { ticker, account, valueEur, isin, quantity, valuedOn };
  });
}

export interface StatementCell {
  x: number;
  text: string;
}

export function parseStatementPages(pages: StatementCell[][][]): BrokerPreview {
  const positions = new Map<string, BrokerPosition>();
  const warnings: string[] = [];
  for (const page of pages) {
    let valuationHeader: StatementCell | undefined;
    let valuationEnd = Infinity;
    let quantityHeader: StatementCell | undefined;
    let quantityEnd = Infinity;
    for (const cells of page) {
      const row = cells.map((cell) => cell.text).join(' ');
      const isins = [...row.matchAll(/\b[A-Z]{2}[A-Z0-9]{9}[0-9]\b/g)].map((match) => match[0]);
      const valueHeaderIndex = cells.findIndex(({ text }) => /^(?:valorisation|valeur de marche|market value)(?: en)?(?: eur)?$/.test(normalize(text)));
      const qtyHeaderIndex = cells.findIndex(({ text }) => /^(?:quantite|quantity|no of shares)$/.test(normalize(text)));
      if (valueHeaderIndex >= 0 && !isins.length) {
        valuationHeader = cells[valueHeaderIndex];
        valuationEnd = cells[valueHeaderIndex + 1]?.x ?? Infinity;
      }
      if (qtyHeaderIndex >= 0 && !isins.length) {
        quantityHeader = cells[qtyHeaderIndex];
        quantityEnd = cells[qtyHeaderIndex + 1]?.x ?? Infinity;
      }
      if (isins.length !== 1) continue;

      const isin = isins[0];
      const getCell = (header: StatementCell | undefined, end: number) => header
        ? cells.filter((cell) => cell.x >= header.x - 4 && cell.x < end - 4).map(({ text }) => text).join(' ')
        : '';
      const valuationCell = getCell(valuationHeader, valuationEnd);
      const isEur = !!valuationHeader && /€|\bEUR\b/i.test(valuationHeader.text + ' ' + valuationCell);
      const value = isEur ? readBrokerNumber(valuationCell) : null;
      const quantity = readBrokerNumber(getCell(quantityHeader, quantityEnd));
      const position: BrokerPosition = {
        ticker: isin, isin, reference: row,
        valuation: value !== null && value > 0 ? String(value) : '',
        quantity: quantity !== null && quantity > 0 ? quantity : undefined,
      };
      if (!positions.has(isin)) {
        positions.set(isin, position);
      } else {
        const previous = positions.get(isin)!;
        if (previous.reference !== row) {
          warnings.push(`Plusieurs lignes mentionnent ${isin}. Vérifie sa valorisation avant de l’importer.`);
          positions.set(isin, { ...previous, valuation: '', quantity: undefined });
        }
      }
    }
  }
  if (!positions.size) {
    throw new Error('Aucun ISIN lisible dans le PDF. Pour un relevé scanné, utilise le tableau CSV ou colle les positions avec leurs en-têtes.');
  }
  return {
    positions: [...positions.values()],
    warnings: [
      'Vérifie les lignes contre le relevé. Le PDF sert de point de départ et les valorisations manquantes doivent être complétées.',
      ...new Set(warnings),
    ],
  };
}
