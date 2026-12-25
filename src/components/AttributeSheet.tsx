import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Search, X } from 'lucide-react';
import { apiDataProvider, parseAttrNanoPrice } from '../data/DataProvider';
import { useAppStore } from '../store/useAppStore';
import { formatCompactCount, formatCryptoPrice } from '../utils/fees';
import { hapticImpact, hapticSelection } from '../utils/telegram';
import { CurrencyIcon, SymbolGlyph } from './CurrencyIcon';

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const TraitThumb: React.FC<{
  category: 'model' | 'symbol';
  giftName: string;
  valueName: string;
}> = ({ category, giftName, valueName }) => {
  const [failed, setFailed] = useState(false);

  if (!giftName || failed) {
    return (
      <span className="w-9 h-9 rounded-lg bg-[#26262C] border border-white/10 flex items-center justify-center text-[#A1A1AA] shrink-0">
        <SymbolGlyph size={18} />
      </span>
    );
  }

  const src =
    category === 'model'
      ? `/api/changes/img/model/${encodeURIComponent(giftName)}/${encodeURIComponent(valueName)}`
      : `/api/changes/img/symbol/${encodeURIComponent(giftName)}/${encodeURIComponent(valueName)}`;

  return (
    <span className="w-9 h-9 rounded-lg overflow-hidden bg-[#26262C] border border-white/10 flex items-center justify-center shrink-0 p-0.5">
      <img
        src={src}
        alt={valueName}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain"
      />
    </span>
  );
};

export const AttributeSheet: React.FC = () => {
  const activeSheet = useAppStore((s) => s.activeSheet);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const filters = useAppStore((s) => s.filters);
  const setFilters = useAppStore((s) => s.setFilters);

  const isOpen =
    activeSheet === 'backdrop' ||
    activeSheet === 'symbol' ||
    activeSheet === 'model';

  const category: 'backdrop' | 'symbol' | 'model' =
    activeSheet === 'symbol'
      ? 'symbol'
      : activeSheet === 'model'
        ? 'model'
        : 'backdrop';

  const currentValues =
    category === 'backdrop'
      ? filters.backdrops
      : category === 'symbol'
        ? filters.symbols
        : filters.models;

  const selectedCollectionAddr = filters.collections[0];

  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<string[]>(currentValues);

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setDraft(currentValues);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSheet]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['attributes-by-gift', selectedCollectionAddr ?? 'default'],
    queryFn: () => apiDataProvider.getAttributesByGift(undefined, selectedCollectionAddr),
    enabled: isOpen,
    staleTime: 60_000,
  });

  const options = useMemo(() => {
    if (!data) return [];
    const group = data.attributes.find(
      (a) => a.trait_type.toLowerCase() === category.toLowerCase()
    );
    if (!group) return [];

    const backdropColorMap = new Map<string, { center: string; edge: string }>();
    for (const bd of data.backdrops ?? []) {
      const center = bd.hex?.centerColor || '#2F6BFF';
      const edge = bd.hex?.edgeColor || '#1A1E2E';
      backdropColorMap.set(normalize(bd.name), { center, edge });
    }

    const q = search.trim().toLowerCase();
    return group.values
      .filter((v) => !q || v.value.toLowerCase().includes(q))
      .map((v) => {
        const colors = backdropColorMap.get(normalize(v.value));
        return {
          id: `${category}-${v.value}`,
          name: v.value,
          count: v.count ?? 0,
          floorPrice: parseAttrNanoPrice(v.floor),
          rentFloorPrice: parseAttrNanoPrice(v.rent_floor),
          centerColor: colors?.center ?? '#2F6BFF',
          edgeColor: colors?.edge ?? '#19223B',
        };
      });
  }, [data, category, search]);

  if (!isOpen) return null;

  const title =
    category === 'backdrop'
      ? 'Backdrop'
      : category === 'symbol'
        ? 'Symbol'
        : 'Model';

  const giftName = data?.giftName || data?.collectionName || '';

  const toggleOption = (name: string) => {
    hapticSelection();
    setDraft((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#1A1A1D] border border-white/10 max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold text-white leading-tight">{title}</h2>
            {data?.collectionName && (
              <p className="text-xs text-[#8E8E93] truncate mt-0.5">
                {data.collectionName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActiveSheet('none')}
            aria-label={`Close ${title}`}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search */}
        <div className="px-5 pb-3">
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E8E93]"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by value..."
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#242429] border border-white/[0.06] text-sm text-white placeholder-[#8E8E93] focus:outline-none focus:border-[#2F6BFF]"
            />
          </div>
        </div>

        {/* Attribute Rows */}
        <div className="flex-1 overflow-y-auto px-5 py-1 space-y-1">
          {isLoading ? (
            <div className="space-y-2.5 py-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-[#242429] animate-shimmer" />
              ))}
            </div>
          ) : isError ? (
            <div className="py-10 text-center space-y-3 px-4">
              <p className="text-sm text-white font-semibold">Could not load {title.toLowerCase()}</p>
              <p className="text-xs text-[#8E8E93]">
                {error instanceof Error ? error.message : 'Please try again.'}
              </p>
              <button
                type="button"
                onClick={() => void refetch()}
                className="px-4 py-2 rounded-xl bg-[#2F6BFF] text-xs font-semibold text-white"
              >
                Retry
              </button>
            </div>
          ) : options.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#8E8E93]">
              No matching {title.toLowerCase()} values
            </p>
          ) : (
            options.map((opt) => {
              const checked = draft.includes(opt.name);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleOption(opt.name)}
                  className="w-full py-2.5 flex items-center gap-3.5 text-left rounded-xl hover:bg-white/[0.03] transition-colors"
                >
                  <div
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-[#2F6BFF] border-[#2F6BFF] text-white'
                        : 'border-white/25 bg-transparent text-transparent'
                    }`}
                  >
                    <Check size={14} strokeWidth={3} />
                  </div>

                  {category === 'backdrop' ? (
                    <span
                      className="w-9 h-9 rounded-full shrink-0 border border-white/15 shadow-inner"
                      style={{
                        background: `radial-gradient(circle at 35% 35%, ${opt.centerColor}, ${opt.edgeColor})`,
                      }}
                    />
                  ) : (
                    <TraitThumb
                      category={category}
                      giftName={giftName}
                      valueName={opt.name}
                    />
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-medium text-white truncate">
                      {opt.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#8E8E93] tabular-nums">
                      <span>Floor:</span>
                      {opt.floorPrice !== null ? (
                        <span className="inline-flex items-center gap-1 text-white/85 font-medium">
                          <CurrencyIcon currency="GRAM" size={12} />
                          <span>{formatCryptoPrice(opt.floorPrice)}</span>
                        </span>
                      ) : (
                        <span>—</span>
                      )}
                    </div>
                  </div>

                  <div className="text-sm font-medium text-[#8E8E93] tabular-nums shrink-0">
                    {formatCompactCount(opt.count)}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer: Attribution + Clear / Apply */}
        <div className="p-4 pt-2.5 border-t border-white/[0.08] bg-[#1A1A1D] space-y-2.5">
          <div className="text-center text-[11px] text-[#8E8E93]/80">
            Gift assets by{' '}
            <a
              href="https://t.me/GiftChanges"
              target="_blank"
              rel="noreferrer"
              className="text-[#60A5FA] hover:underline"
            >
              @GiftChanges
            </a>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                hapticImpact('light');
                setDraft([]);
              }}
              className="h-11 rounded-xl bg-[#27272D] hover:bg-[#32323A] text-sm font-semibold text-white transition-colors"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                hapticImpact('medium');
                if (category === 'backdrop') setFilters({ backdrops: draft });
                if (category === 'symbol') setFilters({ symbols: draft });
                if (category === 'model') setFilters({ models: draft });
                setActiveSheet('none');
              }}
              className="h-11 rounded-xl bg-[#2F6BFF] hover:bg-[#4279FF] text-sm font-semibold text-white transition-colors"
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
