import React, { useState } from 'react';
import {
  Search,
  ArrowUpDown,
  CheckSquare,
  LayoutGrid,
  List,
  ChevronDown,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { SortOption } from '../types/marketplace';
import { hapticImpact, hapticSelection } from '../utils/telegram';

const SORT_LABELS: Array<{ id: SortOption; label: string }> = [
  { id: 'recent', label: 'Recently Listed' },
  { id: 'price_asc', label: 'Price: Low to High' },
  { id: 'price_desc', label: 'Price: High to Low' },
  { id: 'rent_asc', label: 'Rent/Day: Low to High' },
  { id: 'rarity_asc', label: 'Rarity: Most Rare' },
];

interface MarketToolbarProps {
  showGiftFilters?: boolean;
  modeDropdown?: React.ReactNode;
}

export const MarketToolbar: React.FC<MarketToolbarProps> = ({
  showGiftFilters = true,
  modeDropdown,
}) => {
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const sortBy = useAppStore((s) => s.sortBy);
  const setSortBy = useAppStore((s) => s.setSortBy);
  const viewMode = useAppStore((s) => s.viewMode);
  const toggleViewMode = useAppStore((s) => s.toggleViewMode);
  const selectMode = useAppStore((s) => s.selectMode);
  const toggleSelectMode = useAppStore((s) => s.toggleSelectMode);
  const filters = useAppStore((s) => s.filters);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);

  const [sortOpen, setSortOpen] = useState(false);

  return (
    <div className="space-y-2.5">
      {/* Row 1: Search + Sort (+ Select & View toggle for Gifts) */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E8E93] pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#1C1C1F] border border-white/[0.06] text-sm text-white placeholder-[#8E8E93] focus:outline-none focus:border-[#2F6BFF]/60 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E8E93] hover:text-white"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Sort */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              setSortOpen((v) => !v);
            }}
            aria-label="Sort items"
            className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-colors ${
              sortOpen
                ? 'bg-[#2F6BFF] border-[#2F6BFF] text-white'
                : 'bg-[#1C1C1F] border-white/[0.06] text-white/85 hover:bg-[#26262B]'
            }`}
          >
            <ArrowUpDown size={17} />
          </button>

          {sortOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setSortOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-[#222226] border border-white/10 shadow-2xl p-1.5 z-40">
                {SORT_LABELS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      setSortBy(opt.id);
                      setSortOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                      sortBy === opt.id
                        ? 'bg-[#2F6BFF] text-white'
                        : 'text-white/85 hover:bg-white/[0.06]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {showGiftFilters && (
          <>
            {/* Select Mode */}
            <button
              type="button"
              onClick={() => {
                hapticImpact('light');
                toggleSelectMode();
              }}
              aria-label="Toggle multi-select"
              className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-colors ${
                selectMode
                  ? 'bg-[#2F6BFF] border-[#2F6BFF] text-white'
                  : 'bg-[#1C1C1F] border-white/[0.06] text-white/85 hover:bg-[#26262B]'
              }`}
            >
              <CheckSquare size={17} />
            </button>

            {/* Grid/List Toggle */}
            <button
              type="button"
              onClick={() => {
                hapticImpact('light');
                toggleViewMode();
              }}
              aria-label="Toggle grid or list view"
              className="w-10 h-10 rounded-xl bg-[#1C1C1F] border border-white/[0.06] flex items-center justify-center text-white/85 hover:bg-[#26262B] transition-colors"
            >
              {viewMode === 'grid' ? <List size={17} /> : <LayoutGrid size={17} />}
            </button>
          </>
        )}
      </div>

      {/* Row 2: Collections / Model / Backdrop / Symbol (no Filters button) */}
      {(modeDropdown || showGiftFilters) && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {modeDropdown ? (
            modeDropdown
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  hapticImpact('light');
                  setActiveSheet('collections');
                }}
                className={`shrink-0 h-10 px-3.5 rounded-xl flex items-center gap-2 text-sm font-medium border transition-colors whitespace-nowrap ${
                  filters.collections.length > 0
                    ? 'bg-[#2F6BFF]/20 border-[#2F6BFF] text-white'
                    : 'bg-[#1C1C1F] border-white/[0.06] text-white/90 hover:bg-[#26262B]'
                }`}
              >
                <span>
                  Collections
                  {filters.collections.length > 0
                    ? ` (${filters.collections.length})`
                    : ''}
                </span>
                <ChevronDown size={15} className="text-[#8E8E93]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  hapticImpact('light');
                  setActiveSheet('model');
                }}
                className={`shrink-0 h-10 px-3.5 rounded-xl flex items-center gap-2 text-sm font-medium border transition-colors whitespace-nowrap ${
                  filters.models.length > 0
                    ? 'bg-[#2F6BFF]/20 border-[#2F6BFF] text-white'
                    : 'bg-[#1C1C1F] border-white/[0.06] text-white/90 hover:bg-[#26262B]'
                }`}
              >
                <span>
                  Model
                  {filters.models.length > 0 ? ` (${filters.models.length})` : ''}
                </span>
                <ChevronDown size={15} className="text-[#8E8E93]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  hapticImpact('light');
                  setActiveSheet('backdrop');
                }}
                className={`shrink-0 h-10 px-3.5 rounded-xl flex items-center gap-2 text-sm font-medium border transition-colors whitespace-nowrap ${
                  filters.backdrops.length > 0
                    ? 'bg-[#2F6BFF]/20 border-[#2F6BFF] text-white'
                    : 'bg-[#1C1C1F] border-white/[0.06] text-white/90 hover:bg-[#26262B]'
                }`}
              >
                <span>
                  Backdrop
                  {filters.backdrops.length > 0
                    ? ` (${filters.backdrops.length})`
                    : ''}
                </span>
                <ChevronDown size={15} className="text-[#8E8E93]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  hapticImpact('light');
                  setActiveSheet('symbol');
                }}
                className={`shrink-0 h-10 px-3.5 rounded-xl flex items-center gap-2 text-sm font-medium border transition-colors whitespace-nowrap ${
                  filters.symbols.length > 0
                    ? 'bg-[#2F6BFF]/20 border-[#2F6BFF] text-white'
                    : 'bg-[#1C1C1F] border-white/[0.06] text-white/90 hover:bg-[#26262B]'
                }`}
              >
                <span>
                  Symbol
                  {filters.symbols.length > 0
                    ? ` (${filters.symbols.length})`
                    : ''}
                </span>
                <ChevronDown size={15} className="text-[#8E8E93]" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
