import React, { useEffect, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ShoppingCart } from 'lucide-react';
import { dataProvider } from '../data/DataProvider';
import { useAppStore } from '../store/useAppStore';
import { GiftCard } from './GiftCard';
import { MarketToolbar } from './MarketToolbar';
import { EmptyMascot } from './EmptyMascot';
import { hapticImpact } from '../utils/telegram';

export const GiftsTab: React.FC = () => {
  const searchQuery = useAppStore((s) => s.searchQuery);
  const sortBy = useAppStore((s) => s.sortBy);
  const filters = useAppStore((s) => s.filters);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const viewMode = useAppStore((s) => s.viewMode);
  const selectMode = useAppStore((s) => s.selectMode);
  const selectedIds = useAppStore((s) => s.selectedIds);
  const clearSelectedIds = useAppStore((s) => s.clearSelectedIds);
  const toggleSelectMode = useAppStore((s) => s.toggleSelectMode);
  const addToCart = useAppStore((s) => s.addToCart);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['gifts', searchQuery, sortBy, filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      dataProvider.getGifts({
        search: searchQuery,
        sort: sortBy,
        filters,
        cursor: pageParam ?? null,
        limit: 20,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextCursor ? lastPage.nextCursor : undefined,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: '160px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const allGifts = data?.pages.flatMap((p) => p.items) ?? [];

  const handleBulkAddToCart = () => {
    hapticImpact('medium');
    const chosen = allGifts.filter((g) => selectedIds.includes(g.id));
    chosen.forEach((g) =>
      addToCart(g, g.saleType === 'for_rent' ? 'rent' : 'buy', g.rentMinDays ?? 2)
    );
    clearSelectedIds();
    toggleSelectMode();
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* Toolbar */}
      <MarketToolbar showGiftFilters />

      {/* Content */}
      {isLoading ? (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3'
              : 'space-y-2.5'
          }
        >
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div
                className={`rounded-2xl bg-[#1C1C1F] animate-shimmer ${
                  viewMode === 'grid' ? 'aspect-square' : 'h-24'
                }`}
              />
              {viewMode === 'grid' && (
                <>
                  <div className="h-4 w-3/4 rounded bg-[#1C1C1F] animate-shimmer" />
                  <div className="h-4 w-1/2 rounded bg-[#1C1C1F] animate-shimmer" />
                </>
              )}
            </div>
          ))}
        </div>
      ) : isError ? (
        <EmptyMascot
          title="Could not load gifts"
          subtitle={
            error instanceof Error
              ? error.message
              : 'Please check your connection and try again.'
          }
          actionLabel="Retry"
          onAction={() => void refetch()}
        />
      ) : allGifts.length === 0 ? (
        <EmptyMascot
          title="No gifts found"
          subtitle="Try clearing your search or selected filters to see more collectibles."
          actionLabel="Clear search"
          onAction={() => {
            resetFilters();
            setSearchQuery('');
          }}
        />
      ) : (
        <>
          <div
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4'
                : 'space-y-2.5'
            }
          >
            {allGifts.map((gift) => (
              <GiftCard key={gift.id} gift={gift} viewMode={viewMode} />
            ))}
          </div>

          <div ref={loadMoreRef} className="py-4 flex justify-center">
            {isFetchingNextPage && (
              <div className="w-6 h-6 rounded-full border-2 border-[#2F6BFF] border-t-transparent animate-spin" />
            )}
          </div>
        </>
      )}

      {/* Multi-select floating bar */}
      {selectMode && selectedIds.length > 0 && (
        <div className="fixed bottom-[72px] left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-md bg-[#222228]/95 backdrop-blur-md border border-white/15 rounded-2xl p-3 shadow-2xl flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-white tabular-nums pl-1">
            {selectedIds.length} selected
          </span>
          <button
            type="button"
            onClick={handleBulkAddToCart}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2F6BFF] hover:bg-[#4279FF] text-xs font-semibold text-white"
          >
            <ShoppingCart size={15} />
            Add to Cart
          </button>
        </div>
      )}
    </div>
  );
};
