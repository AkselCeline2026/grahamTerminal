import { RotateCcw, Search } from 'lucide-react';
import {
  MosFilterOption,
  RecommendationLevel,
  SectorName,
} from '../types/stock';

export type StrategyPreset = 'DEFENSIVE_30' | 'STRONG_BUY' | 'VALUE_DIV';

interface FilterToolbarProps {
  aaaBondYieldPct: number;
  onChangeAaaBondYieldPct: (val: number) => void;
  maxGrowthCapPct: number;
  onChangeMaxGrowthCapPct: (val: number) => void;
  searchQuery: string;
  onChangeSearchQuery: (val: string) => void;
  selectedSector: SectorName | 'ALL';
  onChangeSector: (val: SectorName | 'ALL') => void;
  selectedRecommendation: RecommendationLevel | 'ALL';
  onChangeRecommendation: (val: RecommendationLevel | 'ALL') => void;
  mosFilter: MosFilterOption;
  onChangeMosFilter: (val: MosFilterOption) => void;
  requireLowPE: boolean;
  onToggleLowPE: () => void;
  requireLowDebt: boolean;
  onToggleLowDebt: () => void;
  requireDividend: boolean;
  onToggleDividend: () => void;
  showPeaFilter: boolean;
  requirePea: boolean;
  onTogglePea: () => void;
  totalCount: number;
  filteredCount: number;
  onApplyPreset: (preset: StrategyPreset) => void;
  onResetFilters: () => void;
}

const SECTORS: { value: SectorName | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Tous secteurs' },
  { value: 'Tech', label: 'Tech' },
  { value: 'Finance', label: 'Finance' },
  { value: 'Santé', label: 'Santé' },
  { value: 'Industrie', label: 'Industrie' },
  { value: 'Énergie', label: 'Énergie' },
  { value: 'Consommation', label: 'Consommation' },
  { value: 'Télécoms', label: 'Télécoms' },
  { value: 'Services publics', label: 'Services publics' },
  { value: 'Matériaux', label: 'Matériaux' },
  { value: 'Immobilier', label: 'Immobilier' },
];

const MOS_OPTIONS: { value: MosFilterOption; label: string }[] = [
  { value: 'ALL', label: 'Toutes' },
  { value: 'GT_0', label: '> 0 %' },
  { value: 'GTE_20', label: '≥ 20 %' },
  { value: 'GTE_30', label: '≥ 30 %' },
  { value: 'GTE_50', label: '≥ 50 %' },
];

const RECOMMENDATIONS: { value: RecommendationLevel | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Toutes recommandations' },
  { value: 'STRONG_BUY', label: 'Fortement acheter' },
  { value: 'BUY', label: 'Acheter' },
  { value: 'HOLD', label: 'À surveiller' },
  { value: 'RISKY', label: 'Risqué' },
  { value: 'AVOID', label: 'Pas acheter · À éviter' },
];

export function FilterToolbar({
  aaaBondYieldPct,
  onChangeAaaBondYieldPct,
  maxGrowthCapPct,
  onChangeMaxGrowthCapPct,
  searchQuery,
  onChangeSearchQuery,
  selectedSector,
  onChangeSector,
  selectedRecommendation,
  onChangeRecommendation,
  mosFilter,
  onChangeMosFilter,
  requireLowPE,
  onToggleLowPE,
  requireLowDebt,
  onToggleLowDebt,
  requireDividend,
  onToggleDividend,
  showPeaFilter,
  requirePea,
  onTogglePea,
  totalCount,
  filteredCount,
  onApplyPreset,
  onResetFilters,
}: FilterToolbarProps) {
  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedSector !== 'ALL' ||
    selectedRecommendation !== 'ALL' ||
    mosFilter !== 'ALL' ||
    requireLowPE ||
    requireLowDebt ||
    requireDividend ||
    (showPeaFilter && requirePea);

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] divide-y divide-slate-200 dark:divide-slate-800">
      {/* Ligne 1 : Paramètres de la formule exacte de Benjamin Graham */}
      <div className="px-4 py-3 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-medium text-slate-900 dark:text-slate-100">
            Formule révisée de Graham :
          </span>
          <code className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 text-blue-700 dark:text-blue-400">
            V = (BPA × (8,5 + 2g) × 4,4) / Y
          </code>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Taux obligations AAA (Y) :
            </span>
            <div className="inline-flex items-center border border-slate-300 dark:border-slate-700 rounded-md bg-slate-50 dark:bg-[#0B0F17] px-2 py-1 focus-within:ring-2 focus-within:ring-blue-500">
              <input
                type="number"
                step="0.1"
                min="0.5"
                max="15"
                value={aaaBondYieldPct}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v)) onChangeAaaBondYieldPct(v);
                }}
                className="w-14 bg-transparent font-mono text-xs text-right text-slate-900 dark:text-slate-100 focus:outline-none tabular-nums"
              />
              <span className="ml-1 font-mono text-xs text-slate-500">%</span>
            </div>
          </label>

          <label className="inline-flex items-center gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Plafond croissance (g max) :
            </span>
            <div className="inline-flex items-center border border-slate-300 dark:border-slate-700 rounded-md bg-slate-50 dark:bg-[#0B0F17] px-2 py-1 focus-within:ring-2 focus-within:ring-blue-500">
              <input
                type="number"
                step="0.5"
                min="0"
                max="30"
                value={maxGrowthCapPct}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v)) onChangeMaxGrowthCapPct(v);
                }}
                className="w-14 bg-transparent font-mono text-xs text-right text-slate-900 dark:text-slate-100 focus:outline-none tabular-nums"
              />
              <span className="ml-1 font-mono text-xs text-slate-500">%</span>
            </div>
          </label>
        </div>
      </div>

      {/* Ligne 2 : Recherche instantanée, Secteur, Marge minimale, Critères défensifs */}
      <div className="p-4 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Recherche instantanée */}
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearchQuery(e.target.value)}
              placeholder="Rechercher par nom ou ticker (ex : Apple, TTE.PA, 7203.T)..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Filtre Secteur */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="sector-filter"
              className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap"
            >
              Secteur :
            </label>
            <select
              id="sector-filter"
              value={selectedSector}
              onChange={(e) =>
                onChangeSector(e.target.value as SectorName | 'ALL')
              }
              className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              {SECTORS.map((sec) => (
                <option key={sec.value} value={sec.value}>
                  {sec.label}
                </option>
              ))}
            </select>
          </div>

          {/* Filtre Recommandation */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="recommendation-filter"
              className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap"
            >
              Avis :
            </label>
            <select
              id="recommendation-filter"
              value={selectedRecommendation}
              onChange={(e) =>
                onChangeRecommendation(
                  e.target.value as RecommendationLevel | 'ALL'
                )
              }
              className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              {RECOMMENDATIONS.map((rec) => (
                <option key={rec.value} value={rec.value}>
                  {rec.label}
                </option>
              ))}
            </select>
          </div>

          {/* Sélecteur Marge de sécurité minimale */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Marge min :
            </span>
            <div
              role="group"
              aria-label="Marge de sécurité minimale"
              className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800"
            >
              {MOS_OPTIONS.map((opt) => {
                const active = mosFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeMosFilter(opt.value)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Critères défensifs de Graham + compteur */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Critères défensifs de Graham :
            </span>

            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 select-none">
              <input
                type="checkbox"
                checked={requireLowPE}
                onChange={onToggleLowPE}
                className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
              />
              <span>PER &lt; 15</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 select-none">
              <input
                type="checkbox"
                checked={requireLowDebt}
                onChange={onToggleLowDebt}
                className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
              />
              <span>Dette / Fonds propres &lt; 1</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 select-none">
              <input
                type="checkbox"
                checked={requireDividend}
                onChange={onToggleDividend}
                className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
              />
              <span>Dividende versé</span>
            </label>

            {showPeaFilter && (
              <label className="inline-flex items-center gap-2 cursor-pointer text-emerald-700 dark:text-emerald-400 font-medium select-none">
                <input
                  type="checkbox"
                  checked={requirePea}
                  onChange={onTogglePea}
                  className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Éligible PEA</span>
              </label>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pl-0 sm:pl-2 sm:border-l border-slate-200 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-0.5">
                Stratégies :
              </span>
              <button
                type="button"
                onClick={() => onApplyPreset('DEFENSIVE_30')}
                className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] hover:border-blue-500/50 text-slate-700 dark:text-slate-300 transition-colors"
              >
                Défensif 3/3 (≥ 30 %)
              </button>
              <button
                type="button"
                onClick={() => onApplyPreset('STRONG_BUY')}
                className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] hover:border-emerald-500/50 text-emerald-700 dark:text-emerald-400 transition-colors"
              >
                Fortement acheter
              </button>
              <button
                type="button"
                onClick={() => onApplyPreset('VALUE_DIV')}
                className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] hover:border-blue-500/50 text-slate-700 dark:text-slate-300 transition-colors"
              >
                Décote + Dividende
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {filteredCount} / {totalCount} valeurs affichées
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Réinitialiser</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
