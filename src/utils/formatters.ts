import { CurrencyCode, EnrichedStock, MarketRegion } from '../types/stock';

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  CHF: 'CHF',
  SEK: 'SEK',
  DKK: 'DKK',
  NOK: 'NOK',
  JPY: '¥',
  HKD: 'HK$',
  KRW: '₩',
};

export function getCurrencyDecimals(currency: CurrencyCode): number {
  return currency === 'JPY' || currency === 'KRW' ? 0 : 2;
}

export function formatPrice(value: number | null, currency: CurrencyCode): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  const decimals = getCurrencyDecimals(currency);
  const formatted = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  const symbol = CURRENCY_SYMBOLS[currency] ?? currency;
  if (currency === 'USD' || currency === 'GBP' || currency === 'HKD') {
    return `${symbol}${formatted}`;
  }
  return `${formatted} ${symbol}`;
}

export function formatPct(value: number | null, showPlus = true, decimals = 1): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  const sign = showPlus && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals).replace('.', ',')} %`;
}

export function formatRatio(value: number | null, decimals = 2): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  return value.toFixed(decimals).replace('.', ',');
}

export function formatTime(isoString?: string): string {
  if (!isoString) return 'Données de référence';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'Données de référence';
  return d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function getMarketLabel(market: MarketRegion): string {
  switch (market) {
    case 'US':
      return 'Marché Américain';
    case 'EU':
      return 'Marché Européen';
    case 'ASIA':
      return 'Marché Asiatique';
  }
}

export function exportStocksToCsv(
  stocks: EnrichedStock[],
  market: MarketRegion,
  aaaYieldPct: number
): void {
  const headers = [
    'Ticker',
    'Entreprise',
    'Marché',
    'Bourse',
    'Éligible PEA',
    'Devise',
    'Secteur',
    'Prix Actuel',
    'Variation Jour (%)',
    'BPA TTM',
    'Croissance g retenue (%)',
    'Taux AAA Y (%)',
    'Valeur Graham - scénario central',
    'Décote centrale (%)',
    'Recommandation Graham',
    'Prix Cible -20%',
    'Prix Cible -30%',
    'Prix Cible -50%',
    'PER',
    'Dette / Fonds Propres',
    'Rendement Dividende (%)',
    'Ratios de repérage (/3)',
    'BPA retenu',
    'Valeur prudente',
    'Décote prudente (%)',
    'Seuil Fortement acheter',
    'Évaluation provisoire',
    'Source des fondamentaux',
    'Contrôlés le',
    'Clôture des fondamentaux TTM',
    'Date du cours',
    'Prix actualisé',
    'Source du cours',
    'Référence des fondamentaux',
    'Critères bloquants',
  ];

  const escapeCsv = (val: string | number | null): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = stocks.map((s) => [
    s.ticker,
    s.name,
    s.market,
    s.exchange,
    s.peaEligible ? 'Oui' : s.market === 'EU' ? 'Non' : 'N/A',
    s.currency,
    s.sector,
    s.price.toFixed(getCurrencyDecimals(s.currency)),
    s.dayChangePct.toFixed(2),
    s.epsTTM.toFixed(2),
    s.graham.gEffective.toFixed(2),
    aaaYieldPct.toFixed(2),
    s.graham.intrinsicValue !== null ? s.graham.intrinsicValue.toFixed(2) : 'N/A',
    s.graham.marginOfSafetyPct !== null
      ? s.graham.marginOfSafetyPct.toFixed(2)
      : 'N/A',
    s.graham.recommendationLabel,
    s.graham.targetPrice20 !== null ? s.graham.targetPrice20.toFixed(2) : 'N/A',
    s.graham.targetPrice30 !== null ? s.graham.targetPrice30.toFixed(2) : 'N/A',
    s.graham.targetPrice50 !== null ? s.graham.targetPrice50.toFixed(2) : 'N/A',
    s.peRatio.toFixed(2),
    s.debtToEquity.toFixed(2),
    s.dividendYieldPct.toFixed(2),
    s.graham.defensiveScore,
    s.graham.valuationEps?.toFixed(2) ?? null,
    s.graham.conservativeValue?.toFixed(2) ?? null,
    s.graham.conservativeMarginPct?.toFixed(2) ?? null,
    s.graham.strongBuyPrice?.toFixed(2) ?? null,
    s.graham.provisional ? 'Oui' : s.graham.valuationEps === null ? 'N/A' : 'Non',
    s.financialHistory?.source ?? null,
    s.financialHistory?.checkedAt ?? null,
    s.financialHistory?.ttmPeriodEnd ?? null,
    s.marketPriceAt ?? null,
    String(s.priceUpdated === true),
    s.quoteSource ?? 'Référence',
    s.financialHistory?.reference ?? null,
    s.graham.qualityReasons.join(' | '),
  ]);

  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsv).join(';'), ...rows.map((r) => r.map(escapeCsv).join(';'))].join(
      '\n'
    );

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `graham_screener_${market.toLowerCase()}_${dateTag}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
