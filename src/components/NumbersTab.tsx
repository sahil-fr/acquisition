import React, { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { dataProvider } from '../data/DataProvider';
import { useAppStore } from '../store/useAppStore';
import { formatCryptoPrice } from '../utils/fees';
import { hapticImpact } from '../utils/telegram';
import { CurrencyIcon } from './CurrencyIcon';
import { MarketToolbar } from './MarketToolbar';
import { EmptyMascot } from './EmptyMascot';

const NumberNftImage: React.FC<{ phoneNumber: string }> = ({ phoneNumber }) => {
  const [failed, setFailed] = useState(false);
  const digits = phoneNumber.replace(/\D/g, '');
  const imgUrl = digits ? `https://nft.fragment.com/number/${digits}.webp` : '';

  useEffect(() => {
    setFailed(false);
  }, [imgUrl]);

  if (imgUrl && !failed) {
    return (
      <img
        src={imgUrl}
        alt={phoneNumber}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
      />
    );
  }

  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center p-3 text-center"
      style={{
        background: 'linear-gradient(135deg, #2AABEE 0%, #229ED9 100%)',
      }}
    >
      <svg viewBox="0 0 24 24" className="w-9 h-9 text-white mb-2 drop-shadow" fill="currentColor" aria-hidden="true">
        <path d="M21.9 4.6c.2-.9-.6-1.6-1.4-1.3L2.8 10.1c-.9.3-.8 1.6.1 1.9l4.6 1.4 1.8 5.5c.3.8 1.3 1 1.8.3l2.6-2.8 4.8 3.5c.7.5 1.7.1 1.9-.7l1.5-14.6ZM9.5 13.3l7.8-4.9c.2-.1.4.2.2.3l-6.4 5.9-.3 3.2-1.3-4.5Z" />
      </svg>
      <span className="text-[13px] font-bold text-white leading-tight break-all tabular-nums">
        {phoneNumber}
      </span>
    </div>
  );
};

export const NumbersTab: React.FC = () => {
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const sortBy = useAppStore((s) => s.sortBy);
  const filters = useAppStore((s) => s.filters);
  const openItemDetail = useAppStore((s) => s.openItemDetail);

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
    queryKey: ['numbers', searchQuery, sortBy, filters, 'for_rent'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      dataProvider.getNumbers({
        search: searchQuery,
        sort: sortBy === 'recent' ? 'price_asc' : sortBy,
        saleType: 'for_rent',
        filters,
        cursor: pageParam ?? null,
        limit: 30,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextCursor ? lastPage.nextCursor : undefined,
    refetchInterval: 60_000,
  });

  const items = data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-3.5 pb-6">
      <MarketToolbar showGiftFilters={false} />

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="aspect-square rounded-2xl bg-[#1C1C1F] animate-shimmer" />
              <div className="h-4 w-3/4 rounded bg-[#1C1C1F] animate-shimmer" />
              <div className="h-4 w-1/2 rounded bg-[#1C1C1F] animate-shimmer" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <EmptyMascot
          title="Failed to load numbers"
          subtitle={error instanceof Error ? error.message : 'Please try again.'}
          actionLabel="Retry"
          onAction={() => void refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyMascot
          title="No numbers found"
          subtitle="Try clearing your search to see available +888 numbers for rent."
          actionLabel="Clear search"
          onAction={() => setSearchQuery('')}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {items.map((num) => (
              <button
                key={num.id}
                type="button"
                onClick={() => {
                  hapticImpact('light');
                  openItemDetail(num);
                }}
                className="group text-left flex flex-col focus:outline-none"
              >
                <div className="aspect-square w-full rounded-2xl overflow-hidden bg-[#1B1B1E] border border-white/[0.06] group-hover:border-white/20 transition-colors">
                  <NumberNftImage phoneNumber={num.phoneNumber} />
                </div>
                <div className="mt-2 px-0.5 min-w-0">
                  <div className="text-[14px] font-medium text-white/95 truncate tabular-nums">
                    {num.phoneNumber}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <CurrencyIcon currency="GRAM" size={16} />
                    <span className="text-[14px] font-bold text-white tabular-nums">
                      {num.rentPricePerDay
                        ? `${formatCryptoPrice(num.rentPricePerDay)}/day`
                        : num.price > 0
                          ? `${formatCryptoPrice(num.price)}/day`
                          : '—'}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {hasNextPage && (
            <div className="py-4 flex justify-center">
              <button
                type="button"
                disabled={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
                className="px-5 h-10 rounded-xl bg-[#1C1C1F] border border-white/10 text-xs font-semibold text-white hover:bg-[#26262B] disabled:opacity-50"
              >
                {isFetchingNextPage ? 'Loading...' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
