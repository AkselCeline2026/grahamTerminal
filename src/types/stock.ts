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
  peaEligible?: boolean;
}

export type RecommendationLevel =
  | 'STRONG_BUY'
  | 'BUY'
  | 'HOLD'
  | 'RISKY'
  | 'AVOID';

export interface GrahamMetrics {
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
  refreshInterval: RefreshIntervalOption;
  browserNotificationsEnabled: boolean;
}
