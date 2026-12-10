export type MarketRegion = 'US' | 'EU' | 'ASIA';

export type CurrencyCode =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'CHF'
  | 'SEK'
  | 'DKK'
  | 'NOK'
  | 'JPY'
  | 'HKD'
  | 'KRW';

export type SectorName =
  | 'Tech'
  | 'Finance'
  | 'Santé'
  | 'Industrie'
  | 'Énergie'
  | 'Consommation'
  | 'Télécoms'
  | 'Services publics'
  | 'Matériaux'
  | 'Immobilier';

export interface FinancialHistory {
  checkedAt: string;
  ttmPeriodEnd?: string;
  source: 'Financial Modeling Prep' | 'Import local' | 'Yahoo Finance';
  reference?: string;
  periods: { date: string; dilutedEps: number; freeCashFlow: number | null }[];
  trailingEps: number | null;
  operatingCashFlowTTM: number | null;
  netDebtToEbitda: number | null;
}

export interface StockAsset {
  ticker: string;
  name: string;
  market: MarketRegion;
  exchange: string;
  currency: CurrencyCode;
  sector: SectorName;
  price: number;
  dayChangePct: number;
  epsTTM: number;
  growth5yPct: number;
  peRatio: number;
  debtToEquity: number;
  dividendYieldPct: number;
  lastUpdated?: string;
  isLive?: boolean;
  priceUpdated?: boolean;
  peaEligible?: boolean;
  marketPriceAt?: string;
  quoteSource?: 'Financial Modeling Prep' | 'Twelve Data' | 'Import local';
  quoteEpsTTM?: number | null;
  financialHistory?: FinancialHistory;
}

export type RecommendationLevel =
  | 'STRONG_BUY'
  | 'BUY'
  | 'HOLD'
  | 'RISKY'
  | 'AVOID';

export interface GrahamMetrics {
  valuationEps: number | null;
  provisional: boolean;
  conservativeValue: number | null;
  conservativeMarginPct: number | null;
  strongBuyPrice: number | null;
  qualityReasons: string[];
  gEffective: number;
  gWasCapped: boolean;
  impliedGrowthPct: number | null;
  intrinsicValue: number | null;
  marginOfSafetyPct: number | null;
  targetPrice20: number | null;
  targetPrice30: number | null;
  targetPrice50: number | null;
  passesPE: boolean;
  passesDebt: boolean;
  paysDividend: boolean;
  defensiveScore: number;
  valuationStatus: 'undervalued' | 'fair' | 'overvalued' | 'invalid';
  recommendation: RecommendationLevel;
  recommendationLabel: string;
  recommendationReason: string;
}

export interface EnrichedStock extends StockAsset {
  graham: GrahamMetrics;
  customGrowthOverride?: number;
}

export type SortField =
  | 'ticker'
  | 'name'
  | 'sector'
  | 'price'
  | 'epsTTM'
  | 'gEffective'
  | 'intrinsicValue'
  | 'marginOfSafetyPct'
  | 'conservativeMarginPct'
  | 'recommendation'
  | 'targetPrice20'
  | 'peRatio'
  | 'debtToEquity'
  | 'dividendYieldPct';

export type SortDirection = 'asc' | 'desc';

export type MosFilterOption = 'ALL' | 'GT_0' | 'GTE_20' | 'GTE_30' | 'GTE_50';

export type RefreshIntervalOption = 'OFF' | '1' | '5' | '15';

export type AlertConditionType = 'MIN_MOS' | 'TARGET_PRICE';

export interface WatchlistItem {
  ticker: string;
  conditionType: AlertConditionType;
  thresholdValue: number;
  enabled: boolean;
  createdAt: string;
  lastTriggeredAt?: string;
}

export interface AlertEvent {
  id: string;
  ticker: string;
  name: string;
  market: MarketRegion;
  currency: CurrencyCode;
  conditionType: AlertConditionType;
  thresholdValue: number;
  observedPrice: number;
  observedMosPct: number | null;
  triggeredAt: string;
  read: boolean;
}

export interface GrahamSettings {
  aaaBondYieldPct: number;
  maxGrowthCapPct: number;
  fmpApiKey: string;
  twelveApiKey: string;
  rememberMarketKeys: boolean;
  refreshInterval: RefreshIntervalOption;
  browserNotificationsEnabled: boolean;
}
