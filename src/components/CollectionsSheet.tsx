import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Search, X } from 'lucide-react';
import { dataProvider } from '../data/DataProvider';
import { useAppStore } from '../store/useAppStore';
import { formatCryptoPrice } from '../utils/fees';
import { hapticImpact, hapticSelection } from '../utils/telegram';
import { CurrencyIcon, SymbolGlyph } from './CurrencyIcon';

const CollectionThumb: React.FC<{ name: string }> = ({ name }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-10 h-10 rounded-xl bg-[#242731] border border-white/10 flex items-center justify-center shrink-0 text-[#8E8E93]">
        <SymbolGlyph size={18} />
      </div>
    );
  }

  return (
    <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-white/10 bg-[#232836]">
      <img
        src={`/api/media/collection/${encodeURIComponent(name)}`}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};

export const CollectionsSheet: React.FC = () => {
  const activeSheet = useAppStore((s) => s.activeSheet);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const filters = useAppStore((s) => s.filters);
  const setFilters = useAppStore((s) => s.setFilters);

  const [search, setSearch] = useState('');
  const [draftSelected, setDraftSelected] = useState<string[]>(filters.collections);

  useEffect(() => {
    if (activeSheet === 'collections') {
      setDraftSelected(filters.collections);
    }
  }, [activeSheet, filters.collections]);

  const {
    data: collections = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['collections', search],
    queryFn: () => dataProvider.getCollections(search, 'gifts'),
    enabled: activeSheet === 'collections',
    refetchInterval: 60_000,
  });

  if (activeSheet !== 'collections') return null;

  const toggleCollection = (id: string) => {
    hapticSelection();
    setDraftSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#1A1A1D] border border-white/10 max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-5 pb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">Collections</h2>
          <button
            type="button"
            onClick={() => setActiveSheet('none')}
            aria-label="Close Collections"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white"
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
              placeholder="Search collections..."
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#242429] border border-white/[0.06] text-sm text-white placeholder-[#8E8E93] focus:outline-none focus:border-[#2F6BFF]"
            />
          </div>
        </div>

        {/* Rows */}
        <div className="flex-1 overflow-y-auto px-4 divide-y divide-white/[0.06]">
          {isLoading ? (
            <div className="space-y-2.5 py-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-[#242429] animate-shimmer" />
              ))}
            </div>
          ) : isError ? (
            <div className="py-10 text-center space-y-3 px-4">
              <p className="text-sm text-white font-semibold">Could not load collections</p>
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
          ) : collections.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#8E8E93]">
              {search ? `No collections match "${search}"` : 'No collections available.'}
            </p>
          ) : (
            collections.map((col) => {
              const checked = draftSelected.includes(col.id);
              const vol = col.volume7d ?? col.volume24h ?? null;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => toggleCollection(col.id)}
                  className="w-full py-3 px-1 flex items-center gap-3 text-left hover:bg-white/[0.03] transition-colors"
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

                  <CollectionThumb name={col.name} />

                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {col.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#8E8E93] tabular-nums">
                      <span>Floor:</span>
                      {col.floorPrice !== null && col.floorPrice !== undefined ? (
                        <span className="inline-flex items-center gap-1 text-white/85 font-medium">
                          <CurrencyIcon currency="GRAM" size={12} />
                          <span>{formatCryptoPrice(col.floorPrice)}</span>
                        </span>
                      ) : (
                        <span>—</span>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <div className="flex items-center justify-end gap-1 text-xs font-semibold text-white">
                      <CurrencyIcon currency="GRAM" size={13} />
                      <span>{vol !== null ? formatCryptoPrice(vol) : '—'}</span>
                    </div>
                    <div className="text-[11px] text-[#8E8E93] mt-0.5">
                      {vol !== null ? '7d vol' : '—'}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer: Credit + Clear / Apply */}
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
                setDraftSelected([]);
              }}
              className="h-11 rounded-xl bg-[#27272D] hover:bg-[#32323A] text-sm font-semibold text-white transition-colors"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                hapticImpact('medium');
                setFilters({ collections: draftSelected });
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
