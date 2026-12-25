import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  CurrencyCode,
  FilterState,
  GiftOriginType,
  MarketplaceSource,
  SaleType,
} from '../types/marketplace';
import { hapticImpact, hapticSelection } from '../utils/telegram';

type AccordionSection =
  | 'saleType'
  | 'giftType'
  | 'marketplace'
  | 'coins'
  | 'ownership'
  | 'priceRange'
  | 'attributes';

export const FiltersSheet: React.FC = () => {
  const activeSheet = useAppStore((s) => s.activeSheet);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const filters = useAppStore((s) => s.filters);
  const setFilters = useAppStore((s) => s.setFilters);
  const resetFilters = useAppStore((s) => s.resetFilters);

  const [draft, setDraft] = useState<FilterState>(filters);
  const [openSections, setOpenSections] = useState<Record<AccordionSection, boolean>>({
    saleType: false,
    giftType: false,
    marketplace: false,
    coins: false,
    ownership: false,
    priceRange: false,
    attributes: true,
  });
  const [attrSearch, setAttrSearch] = useState('');

  useEffect(() => {
    if (activeSheet === 'filters') {
      setDraft(filters);
    }
  }, [activeSheet, filters]);

  if (activeSheet !== 'filters') return null;

  const toggleSection = (sec: AccordionSection) => {
    hapticSelection();
    setOpenSections((prev) => ({ ...prev, [sec]: !prev[sec] }));
  };

  const toggleInArray = <T extends string>(arr: T[], val: T): T[] =>
    arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];

  const handleApply = () => {
    hapticImpact('medium');
    setFilters(draft);
    setActiveSheet('none');
  };

  const handleClear = () => {
    hapticImpact('light');
    resetFilters();
    setDraft({
      saleTypes: [],
      giftTypes: [],
      marketplaces: [],
      coins: [],
      ownership: [],
      priceMin: '',
      priceMax: '',
      collections: [],
      backdrops: [],
      symbols: [],
      models: [],
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#1C1C1F] border border-white/10 max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-5 pb-3 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-white">Filters</h2>
          <button
            type="button"
            onClick={() => setActiveSheet('none')}
            aria-label="Close Filters"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Accordions */}
        <div className="flex-1 overflow-y-auto px-5 divide-y divide-white/[0.07]">
          {/* Sale Type */}
          <div className="py-3.5">
            <button
              type="button"
              onClick={() => toggleSection('saleType')}
              className="w-full flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-medium text-white">Sale Type</span>
              <ChevronDown
                size={18}
                className={`text-[#8E8E93] transition-transform ${
                  openSections.saleType ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openSections.saleType && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'for_sale', label: 'For Sale' },
                    { id: 'for_rent', label: 'For Rent' },
                    { id: 'for_auction', label: 'For Auction' },
                  ] as Array<{ id: SaleType; label: string }>
                ).map((opt) => {
                  const active = draft.saleTypes.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          saleTypes: toggleInArray(d.saleTypes, opt.id),
                        }))
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[#2F6BFF] border-[#2F6BFF] text-white'
                          : 'bg-[#26262B] border-white/10 text-white/85'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Gift Type */}
          <div className="py-3.5">
            <button
              type="button"
              onClick={() => toggleSection('giftType')}
              className="w-full flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-medium text-white">Gift Type</span>
              <ChevronDown
                size={18}
                className={`text-[#8E8E93] transition-transform ${
                  openSections.giftType ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openSections.giftType && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(['onchain', 'offchain'] as GiftOriginType[]).map((opt) => {
                  const active = draft.giftTypes.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          giftTypes: toggleInArray(d.giftTypes, opt),
                        }))
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border capitalize transition-colors ${
                        active
                          ? 'bg-[#2F6BFF] border-[#2F6BFF] text-white'
                          : 'bg-[#26262B] border-white/10 text-white/85'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Marketplace */}
          <div className="py-3.5">
            <button
              type="button"
              onClick={() => toggleSection('marketplace')}
              className="w-full flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-medium text-white">Marketplace</span>
              <ChevronDown
                size={18}
                className={`text-[#8E8E93] transition-transform ${
                  openSections.marketplace ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openSections.marketplace && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  ['Acquisition', 'Marketapp', 'MRKT', 'Fragment', 'Tonnel'] as MarketplaceSource[]
                ).map((m) => {
                  const active = draft.marketplaces.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          marketplaces: toggleInArray(d.marketplaces, m),
                        }))
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[#2F6BFF] border-[#2F6BFF] text-white'
                          : 'bg-[#26262B] border-white/10 text-white/85'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Coins */}
          <div className="py-3.5">
            <button
              type="button"
              onClick={() => toggleSection('coins')}
              className="w-full flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-medium text-white">Coins</span>
              <ChevronDown
                size={18}
                className={`text-[#8E8E93] transition-transform ${
                  openSections.coins ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openSections.coins && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(['TON', 'GRAM', 'USDT'] as CurrencyCode[]).map((c) => {
                  const active = draft.coins.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          coins: toggleInArray(d.coins, c),
                        }))
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[#2F6BFF] border-[#2F6BFF] text-white'
                          : 'bg-[#26262B] border-white/10 text-white/85'
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Ownership */}
          <div className="py-3.5">
            <button
              type="button"
              onClick={() => toggleSection('ownership')}
              className="w-full flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-medium text-white">Ownership</span>
              <ChevronDown
                size={18}
                className={`text-[#8E8E93] transition-transform ${
                  openSections.ownership ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openSections.ownership && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'all', label: 'All Owners' },
                    { id: 'verified', label: 'Verified Only' },
                    { id: 'instant_sell', label: 'Instant Liquidity' },
                  ] as const
                ).map((o) => {
                  const active = draft.ownership.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          ownership: toggleInArray(d.ownership, o.id),
                        }))
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[#2F6BFF] border-[#2F6BFF] text-white'
                          : 'bg-[#26262B] border-white/10 text-white/85'
                      }`}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Price Range */}
          <div className="py-3.5">
            <button
              type="button"
              onClick={() => toggleSection('priceRange')}
              className="w-full flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-medium text-white">Price Range</span>
              <ChevronDown
                size={18}
                className={`text-[#8E8E93] transition-transform ${
                  openSections.priceRange ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openSections.priceRange && (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  min="0"
                  placeholder="Min TON"
                  value={draft.priceMin}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, priceMin: e.target.value }))
                  }
                  className="h-10 px-3 rounded-xl bg-[#26262B] border border-white/10 text-sm text-white placeholder-[#8E8E93] tabular-nums focus:outline-none focus:border-[#2F6BFF]"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Max TON"
                  value={draft.priceMax}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, priceMax: e.target.value }))
                  }
                  className="h-10 px-3 rounded-xl bg-[#26262B] border border-white/10 text-sm text-white placeholder-[#8E8E93] tabular-nums focus:outline-none focus:border-[#2F6BFF]"
                />
              </div>
            )}
          </div>

          {/* Attributes */}
          <div className="py-3.5">
            <button
              type="button"
              onClick={() => toggleSection('attributes')}
              className="w-full flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-medium text-white">Attributes</span>
              <ChevronDown
                size={18}
                className={`text-[#8E8E93] transition-transform ${
                  openSections.attributes ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openSections.attributes && (
              <div className="mt-3 space-y-2">
                <div className="relative">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E8E93]"
                  />
                  <input
                    type="text"
                    value={attrSearch}
                    onChange={(e) => setAttrSearch(e.target.value)}
                    placeholder="Search attribute category..."
                    className="w-full h-10 pl-10 pr-3 rounded-xl bg-[#252529] border border-white/[0.06] text-sm text-white placeholder-[#8E8E93] focus:outline-none focus:border-[#2F6BFF]"
                  />
                </div>

                {(
                  [
                    {
                      key: 'backdrop' as const,
                      label: 'BACKDROP',
                      count: filters.backdrops.length,
                    },
                    {
                      key: 'symbol' as const,
                      label: 'SYMBOL',
                      count: filters.symbols.length,
                    },
                    {
                      key: 'model' as const,
                      label: 'MODEL',
                      count: filters.models.length,
                    },
                  ]
                )
                  .filter((row) =>
                    row.label.toLowerCase().includes(attrSearch.toLowerCase())
                  )
                  .map((row) => (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => {
                        hapticImpact('light');
                        setFilters(draft);
                        setActiveSheet(row.key);
                      }}
                      className="w-full py-2.5 flex items-center justify-between text-left text-xs font-semibold tracking-wider text-[#8E8E93] hover:text-white transition-colors"
                    >
                      <span>{row.label}</span>
                      <span className="flex items-center gap-1.5">
                        {row.count > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-[#2F6BFF] text-white text-[10px]">
                            {row.count}
                          </span>
                        )}
                        <ChevronRight size={16} />
                      </span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer: Clear / Apply */}
        <div className="p-4 border-t border-white/[0.08] grid grid-cols-2 gap-3 bg-[#1C1C1F]">
          <button
            type="button"
            onClick={handleClear}
            className="h-11 rounded-xl bg-[#2A2A30] hover:bg-[#35353D] text-sm font-semibold text-white transition-colors"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="h-11 rounded-xl bg-[#2F6BFF] hover:bg-[#4279FF] text-sm font-semibold text-white transition-colors"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
