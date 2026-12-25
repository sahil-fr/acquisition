import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowUpRight, TrendingUp } from 'lucide-react';
import { dataProvider } from '../data/DataProvider';
import { useAppStore } from '../store/useAppStore';
import { formatCryptoPrice } from '../utils/fees';
import { hapticImpact, hapticSelection } from '../utils/telegram';
import { CurrencyIcon } from './CurrencyIcon';
import { GiftArtwork } from './GiftArtwork';
import { EmptyMascot } from './EmptyMascot';

export const ExplorerScreen: React.FC = () => {
  const openItemDetail = useAppStore((s) => s.openItemDetail);
  const setBottomTab = useAppStore((s) => s.setBottomTab);
  const setMarketSubTab = useAppStore((s) => s.setMarketSubTab);
  const setFilters = useAppStore((s) => s.setFilters);
  const resetFilters = useAppStore((s) => s.resetFilters);

  const [filterType, setFilterType] = useState<'all' | 'sale' | 'rent' | 'bid'>('all');

  const {
    data: collections = [],
    isLoading: colsLoading,
  } = useQuery({
    queryKey: ['collections', 'explorer'],
    queryFn: () => dataProvider.getCollections('', 'gifts'),
    refetchInterval: 60_000,
  });

  const {
    data: feed = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['explorer-feed'],
    queryFn: () => dataProvider.getExplorerFeed(),
    refetchInterval: 60_000,
  });

  const filtered = feed.filter(
    (item) => filterType === 'all' || item.eventType === filterType
  );

  const handleOpenTarget = async (targetItemId?: string) => {
    if (!targetItemId) return;
    hapticImpact('light');
    const found = await dataProvider.getItem(targetItemId);
    if (found) openItemDetail(found);
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Explorer</h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Live Marketapp activity across Gifts, Numbers & Usernames
          </p>
        </div>
        <Activity size={20} className="text-[#2F6BFF]" />
      </div>

      {/* Market Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-[#1A1A1E] border border-white/[0.06] p-3.5">
          <div className="text-xs text-[#8E8E93]">7d Volume</div>
          <div className="mt-1 flex items-center gap-1.5 text-lg font-bold text-white tabular-nums">
            <CurrencyIcon currency="TON" size={17} />
            <span>
              {collections.length > 0 && collections.some((c) => c.volume7d !== null && c.volume7d !== undefined)
                ? formatCryptoPrice(
                    collections.reduce((sum, c) => sum + (c.volume7d ?? 0), 0)
                  )
                : '—'}
            </span>
          </div>
          <div className="mt-0.5 text-xs text-[#8E8E93]">From Marketapp API</div>
        </div>

        <div className="rounded-2xl bg-[#1A1A1E] border border-white/[0.06] p-3.5">
          <div className="text-xs text-[#8E8E93]">For Rent</div>
          <div className="mt-1 text-lg font-bold text-white tabular-nums">
            {collections.length > 0 && collections.some((c) => c.forRent !== null && c.forRent !== undefined)
              ? collections.reduce((sum, c) => sum + (c.forRent ?? 0), 0).toLocaleString()
              : '—'}
          </div>
          <div className="mt-0.5 text-xs font-semibold text-[#5EA1FF]">
            2% escrow fee
          </div>
        </div>

        <div className="hidden sm:block rounded-2xl bg-[#1A1A1E] border border-white/[0.06] p-3.5">
          <div className="text-xs text-[#8E8E93]">Indexed Collections</div>
          <div className="mt-1 text-lg font-bold text-white tabular-nums">
            {collections.length > 0 ? collections.length : '—'}
          </div>
          <div className="mt-0.5 text-xs text-[#8E8E93]">60s refresh</div>
        </div>
      </div>

      {/* Top Collections Strip */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <TrendingUp size={16} className="text-[#2F6BFF]" />
          <h2 className="text-sm font-bold text-white">Gift Collections</h2>
        </div>

        {colsLoading ? (
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="shrink-0 w-40 h-24 rounded-2xl bg-[#1C1C1F] animate-shimmer" />
            ))}
          </div>
        ) : collections.length === 0 ? (
          <p className="text-xs text-[#8E8E93]">No collection stats available.</p>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {collections.slice(0, 10).map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => {
                  hapticImpact('light');
                  resetFilters();
                  setFilters({ collections: [col.id] });
                  setBottomTab('market');
                  setMarketSubTab('gifts');
                }}
                className="shrink-0 w-40 rounded-2xl bg-[#1A1A1E] border border-white/[0.06] hover:border-white/15 p-3 text-left transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl overflow-hidden shrink-0">
                    <GiftArtwork
                      lottieKey={col.iconKey ?? ''}
                      accentColor={col.accentColor ?? '#2F6BFF'}
                      backdropColor="#232836"
                      backdropSecondaryColor="#141418"
                      size="sm"
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {col.name}
                    </div>
                    <div className="text-[11px] text-[#8E8E93] tabular-nums">
                      {col.listedCount !== null ? `${col.listedCount} listed` : '—'}
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#8E8E93] tabular-nums">
                  <span>Floor</span>
                  <span className="font-semibold text-white">
                    {col.floorPrice !== null && col.floorPrice !== undefined
                      ? `${formatCryptoPrice(col.floorPrice)} TON`
                      : '—'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Activity Filter Chips */}
      <div className="flex items-center gap-2">
        {(
          [
            { id: 'all', label: 'All Activity' },
            { id: 'sale', label: 'Sales' },
            { id: 'rent', label: 'Rents' },
            { id: 'bid', label: 'Bids' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              hapticSelection();
              setFilterType(tab.id);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              filterType === tab.id
                ? 'bg-[#2F6BFF] text-white'
                : 'bg-[#1C1C1F] text-[#8E8E93] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Activity List */}
      {isLoading ? (
        <div className="space-y-2.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-2xl bg-[#1C1C1F] animate-shimmer" />
          ))}
        </div>
      ) : isError ? (
        <EmptyMascot
          title="Could not load activity feed"
          subtitle={error instanceof Error ? error.message : 'Please try again.'}
          actionLabel="Retry"
          onAction={() => void refetch()}
        />
      ) : filtered.length === 0 ? (
        <EmptyMascot
          title="No recent activity"
          subtitle="Live sales and rentals from Marketapp will appear here."
        />
      ) : (
        <div className="divide-y divide-white/[0.06] rounded-2xl bg-[#1A1A1E] border border-white/[0.06]">
          {filtered.map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => void handleOpenTarget(ev.targetItemId)}
              className="w-full p-3.5 flex items-center gap-3 text-left hover:bg-white/[0.03] transition-colors"
            >
              <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-white/10">
                <div className="w-full h-full bg-[#20273B] flex items-center justify-center">
                  <CurrencyIcon currency={ev.currency} size={20} />
                </div>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-white truncate">
                    {ev.title}
                  </span>
                  <ArrowUpRight size={13} className="text-[#8E8E93] shrink-0" />
                </div>
                <p className="text-xs text-[#8E8E93] truncate mt-0.5">
                  {ev.subtitle}
                </p>
              </div>

              <div className="text-right shrink-0 tabular-nums">
                <div className="flex items-center justify-end gap-1 text-sm font-bold text-white">
                  <CurrencyIcon currency={ev.currency} size={14} />
                  <span>{ev.price !== null ? formatCryptoPrice(ev.price) : '—'}</span>
                </div>
                <div className="text-[11px] text-[#8E8E93] mt-0.5">
                  {ev.eventType.toUpperCase()} · {ev.timestampText}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
