import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronRight,
  Equal,
  ExternalLink,
  Info,
  Link2,
  Pencil,
  Sparkles,
} from 'lucide-react';
import {
  fetchMyOrdersApi,
  getTelegramInitData,
  StarsOrderStatus,
} from '../services/ordersStore';
import { useAppStore } from '../store/useAppStore';
import { formatCryptoPrice, shortenAddress, toUsd } from '../utils/fees';
import { hapticImpact, hapticSelection } from '../utils/telegram';
import { CurrencyIcon, NetworkIcon } from './CurrencyIcon';
import { TelegramStarIcon } from './TelegramStarIcon';
import { EmptyMascot } from './EmptyMascot';
import { GiftCard } from './GiftCard';
import { MarketToolbar } from './MarketToolbar';

const AVATAR_GRADIENTS = [
  'from-[#2AABEE] to-[#229ED9]',
  'from-[#6366F1] to-[#2F6BFF]',
  'from-[#10B981] to-[#0EA5E9]',
  'from-[#EC4899] to-[#8B5CF6]',
  'from-[#F59E0B] to-[#EF4444]',
];

function getInitials(firstName?: string, lastName?: string, fallback?: string): string {
  if (firstName) {
    return `${firstName[0] ?? ''}${lastName?.[0] ?? ''}`.toUpperCase();
  }
  if (fallback) return fallback.slice(0, 2).toUpperCase();
  return 'AQ';
}

function getGradient(seed: string | number): string {
  const num = typeof seed === 'number' ? seed : seed.charCodeAt(0) || 0;
  return AVATAR_GRADIENTS[Math.abs(num) % AVATAR_GRADIENTS.length];
}

const STATUS_BADGE: Record<StarsOrderStatus, { label: string; cls: string }> = {
  awaiting_payment: {
    label: 'Awaiting Payment',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  paid_pending_delivery: {
    label: 'Paid · Pending',
    cls: 'bg-[#2F6BFF]/20 text-[#60A5FA] border-[#2F6BFF]/40',
  },
  delivered: {
    label: 'Delivered',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  rejected: {
    label: 'Rejected',
    cls: 'bg-red-500/15 text-red-300 border-red-500/30',
  },
  expired: {
    label: 'Expired',
    cls: 'bg-white/10 text-[#8E8E93] border-white/10',
  },
};

export const MyItemsScreen: React.FC = () => {
  const wallet = useAppStore((s) => s.wallet);
  const telegramUser = useAppStore((s) => s.telegramUser);
  const ownedItems = useAppStore((s) => s.ownedItems);
  const rentedItems = useAppStore((s) => s.rentedItems);
  const offers = useAppStore((s) => s.offers);
  const favorites = useAppStore((s) => s.favorites);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const setBottomTab = useAppStore((s) => s.setBottomTab);
  const openItemDetail = useAppStore((s) => s.openItemDetail);
  const pushToast = useAppStore((s) => s.pushToast);

  const [profileExpanded, setProfileExpanded] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [compactTab, setCompactTab] = useState<'orders' | 'all' | 'gifts' | 'numbers' | 'usernames'>('orders');
  const [profileTab, setProfileTab] = useState<'collected' | 'orders' | 'offers' | 'favorites'>('collected');

  const hasTelegramInitData = Boolean(getTelegramInitData());

  const {
    data: orders = [],
    isLoading: ordersLoading,
    isError: ordersError,
    error: ordersErrorObj,
    refetch: refetchOrders,
  } = useQuery({
    queryKey: ['my-orders'],
    queryFn: fetchMyOrdersApi,
    enabled: hasTelegramInitData,
    refetchInterval: hasTelegramInitData ? 30_000 : false,
  });

  const allMyAssets = [...ownedItems, ...rentedItems.map((r) => r.item)];
  const favoriteAssets = allMyAssets.filter((i) => favorites.includes(i.id));

  const filteredCompactAssets = allMyAssets.filter((item) => {
    if (compactTab === 'gifts') return item.kind === 'gift';
    if (compactTab === 'numbers') return item.kind === 'number';
    if (compactTab === 'usernames') return item.kind === 'username';
    return true;
  });

  const displayName = telegramUser
    ? [telegramUser.firstName, telegramUser.lastName].filter(Boolean).join(' ')
    : wallet.connected
      ? shortenAddress(wallet.address, 6, 4)
      : 'Guest';

  const initials = getInitials(
    telegramUser?.firstName,
    telegramUser?.lastName,
    wallet.connected ? wallet.address.slice(2, 4) : 'AQ'
  );
  const avatarGradient = getGradient(telegramUser?.id ?? displayName);

  const renderAvatar = (sizeClass: string, textClass: string) => {
    if (telegramUser?.photoUrl && !avatarError) {
      return (
        <img
          src={telegramUser.photoUrl}
          alt={displayName}
          referrerPolicy="no-referrer"
          onError={() => setAvatarError(true)}
          className={`${sizeClass} rounded-full object-cover border border-white/15 shrink-0`}
        />
      );
    }
    return (
      <div
        className={`${sizeClass} rounded-full bg-gradient-to-br ${avatarGradient} flex items-center justify-center ${textClass} font-bold text-white border border-white/15 shrink-0 select-none`}
      >
        {initials}
      </div>
    );
  };

  const renderOrdersList = () => (
    <div className="space-y-3">
      {!hasTelegramInitData ? (
        <EmptyMascot
          title="Open in Telegram"
          subtitle="Your orders are tied to your verified Telegram account and load automatically inside the Mini App."
        />
      ) : ordersLoading ? (
        <div className="space-y-2.5">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-[#1A1A1E] border border-white/[0.06] animate-pulse"
            />
          ))}
        </div>
      ) : ordersError ? (
        <div className="rounded-2xl bg-[#1A1A1E] border border-red-500/25 p-4 text-center space-y-2">
          <div className="text-sm font-semibold text-white">Could not load orders</div>
          <div className="text-xs text-[#8E8E93]">
            {ordersErrorObj instanceof Error ? ordersErrorObj.message : 'Please try again.'}
          </div>
          <button
            type="button"
            onClick={() => void refetchOrders()}
            className="mt-1 px-4 h-8 rounded-xl bg-[#2F6BFF] hover:bg-[#4279FF] text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      ) : orders.length === 0 ? (
        <EmptyMascot
          title="No Stars or Premium orders"
          subtitle="Your Stars and Premium orders and live delivery status will appear here."
          actionLabel="Order Stars"
          onAction={() => setBottomTab('stars')}
        />
      ) : (
        <div className="space-y-2.5">
          {orders.map((order) => {
            const badge = STATUS_BADGE[order.status] ?? STATUS_BADGE.awaiting_payment;
            return (
              <div
                key={order.orderId}
                className="rounded-2xl bg-[#1A1A1E] border border-white/[0.07] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
                      <TelegramStarIcon size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {order.product === 'stars'
                          ? `${order.quantity.toLocaleString()} Stars`
                          : `Premium · ${order.quantity} months`}
                      </div>
                      <div className="text-xs text-[#8E8E93] truncate">
                        {order.recipient} · {order.orderId}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs">
                  <div className="inline-flex items-center gap-1.5 font-semibold text-white tabular-nums">
                    <CurrencyIcon currency={order.coin} size={14} />
                    <span>
                      {order.amount} {order.coin}
                    </span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] text-[#A1A1AA]">
                      <NetworkIcon network={order.network} size={10} />
                      {order.network.toUpperCase()}
                    </span>
                  </div>
                  {order.txUrl ? (
                    <a
                      href={order.txUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#60A5FA] hover:underline font-medium"
                    >
                      <span>TX</span>
                      <ExternalLink size={11} />
                    </a>
                  ) : null}
                </div>

                {order.status === 'rejected' && order.rejectReason && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/20 px-2.5 py-1.5 text-xs text-red-200">
                    Reason: {order.rejectReason}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  if (profileExpanded) {
    return (
      <div className="space-y-4 pb-8 pt-1">
        <div className="flex items-center gap-3.5">
          {renderAvatar('w-16 h-16', 'text-xl')}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-xl font-bold text-white truncate">{displayName}</h1>
              <button
                type="button"
                onClick={() => setProfileExpanded(false)}
                className="text-xs font-semibold text-[#8E8E93] hover:text-white"
              >
                Compact
              </button>
            </div>
            <div className="text-xs text-[#8E8E93] truncate">
              {telegramUser?.username ? `@${telegramUser.username}` : null}
              {telegramUser?.username && wallet.connected ? ' · ' : null}
              {wallet.connected ? shortenAddress(wallet.address, 5, 4) : 'Wallet not connected'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <div>
            <div className="text-xs text-[#8E8E93]">balance</div>
            <div className="text-sm font-bold text-white tabular-nums mt-0.5">
              {wallet.connected && wallet.balanceTon !== null
                ? `${formatCryptoPrice(wallet.balanceTon)} GRAM`
                : '—'}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#8E8E93]">active rentals</div>
            <div className="text-sm font-bold text-white tabular-nums mt-0.5">
              {rentedItems.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#8E8E93]">orders</div>
            <div className="text-sm font-bold text-white tabular-nums mt-0.5">
              {orders.length}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveSheet('wallet')}
            className="shrink-0 h-9 px-3.5 rounded-full bg-[#1F1F23] border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <Pencil size={14} />
            Wallet
          </button>
          <button
            type="button"
            onClick={() => pushToast('Active rentals & Fragment sync arrive in Part 3', 'info')}
            className="shrink-0 h-9 px-3.5 rounded-full bg-[#1F1F23] border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <Link2 size={14} />
            Fragment
          </button>
        </div>

        <div className="grid grid-cols-4 border-b border-white/[0.08]">
          {(
            [
              { id: 'collected', label: 'Collected' },
              { id: 'orders', label: 'Orders' },
              { id: 'offers', label: 'Offers' },
              { id: 'favorites', label: 'Favorites' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                hapticSelection();
                setProfileTab(t.id);
              }}
              className={`py-3 text-sm font-semibold border-b-2 transition-colors ${
                profileTab === t.id
                  ? 'border-white text-white'
                  : 'border-transparent text-[#8E8E93]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {profileTab === 'orders' && renderOrdersList()}

        {profileTab === 'collected' && (
          <>
            {allMyAssets.length === 0 ? (
              <EmptyMascot
                title="You have no NFTs yet."
                subtitle="Active rentals appear here once confirmed on-chain."
                actionLabel="Explore Market"
                onAction={() => setBottomTab('market')}
              />
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {allMyAssets.map((item) =>
                  item.kind === 'gift' ? (
                    <GiftCard key={item.id} gift={item} viewMode="grid" />
                  ) : (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openItemDetail(item)}
                      className="p-4 rounded-2xl bg-[#1A1A1E] border border-white/10 text-left"
                    >
                      <div className="text-sm font-bold text-white">
                        {item.kind === 'number' ? item.phoneNumber : item.handle}
                      </div>
                      <div className="mt-1 text-xs text-[#8E8E93]">
                        {formatCryptoPrice(item.price)} GRAM
                      </div>
                    </button>
                  )
                )}
              </div>
            )}
          </>
        )}

        {profileTab === 'offers' && (
          <>
            {offers.length === 0 ? (
              <EmptyMascot
                title="No active offers"
                subtitle="Offers you submit appear here."
              />
            ) : (
              <div className="space-y-2.5">
                {offers.map((o) => (
                  <div
                    key={o.id}
                    className="p-3.5 rounded-2xl bg-[#1A1A1E] border border-white/[0.06] flex items-center justify-between"
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">{o.itemTitle}</div>
                      <div className="text-xs text-[#8E8E93]">
                        Expires in {o.durationValue} {o.durationUnit}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-white tabular-nums">
                      <CurrencyIcon currency={o.currency} size={15} />
                      <span>{formatCryptoPrice(o.amount)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {profileTab === 'favorites' && (
          <>
            {favoriteAssets.length === 0 ? (
              <EmptyMascot
                title="No favorites yet"
                subtitle={
                  favorites.length > 0
                    ? `${favorites.length} item(s) favorited in this session.`
                    : 'Tap the heart icon on any collectible to save it here.'
                }
              />
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {favoriteAssets.map((item) =>
                  item.kind === 'gift' ? (
                    <GiftCard key={item.id} gift={item} viewMode="grid" />
                  ) : null
                )}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8 pt-1">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            hapticImpact('light');
            setProfileExpanded(true);
          }}
          className="flex-1 h-12 px-3 rounded-full bg-[#1C1C1F] border border-white/[0.06] hover:bg-[#242429] flex items-center justify-between transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {renderAvatar('w-8 h-8', 'text-xs')}
            <span className="text-[15px] font-semibold text-white truncate">
              {telegramUser ? displayName : 'Open profile'}
            </span>
          </div>
          <ChevronRight size={18} className="text-[#8E8E93] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            hapticImpact('light');
            setActiveSheet('menu');
          }}
          aria-label="Account Menu"
          className="w-12 h-12 rounded-full bg-[#1C1C1F] border border-white/[0.06] hover:bg-[#242429] flex items-center justify-center text-white"
        >
          <Equal size={18} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setActiveSheet('wallet')}
          className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-3 flex items-center gap-2.5 text-left hover:border-white/15 transition-colors"
        >
          <CurrencyIcon currency="GRAM" size={28} />
          <div className="min-w-0">
            <div className="text-sm font-bold text-white tabular-nums truncate">
              {wallet.connected && wallet.balanceTon !== null
                ? `${formatCryptoPrice(wallet.balanceTon)} · $${toUsd(wallet.balanceTon, 'GRAM')}`
                : '—'}
            </div>
            <div className="text-xs text-[#8E8E93]">GRAM</div>
          </div>
        </button>

        <div className="rounded-2xl bg-[#1C1C1F] border border-white/[0.06] p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-gradient-to-tr from-fuchsia-500 via-amber-400 to-rose-500 flex items-center justify-center shrink-0">
              <Sparkles size={14} className="text-white" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white tabular-nums">
                {orders.length}
              </div>
              <div className="text-xs text-[#8E8E93]">orders</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCompactTab('orders')}
            aria-label="Orders info"
            className="text-[#8E8E93] hover:text-white shrink-0"
          >
            <Info size={16} />
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-5 overflow-x-auto no-scrollbar border-b border-white/[0.07]">
        {(
          [
            { id: 'orders', label: 'Orders' },
            { id: 'all', label: 'All' },
            { id: 'gifts', label: 'Gifts' },
            { id: 'numbers', label: 'Numbers' },
            { id: 'usernames', label: 'Usernames' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              hapticSelection();
              setCompactTab(t.id);
            }}
            className={`relative py-2.5 text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              compactTab === t.id ? 'text-white' : 'text-[#8E8E93]'
            }`}
          >
            {t.label}
            {compactTab === t.id && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-white" />
            )}
          </button>
        ))}
      </div>

      {compactTab === 'orders' ? (
        renderOrdersList()
      ) : (
        <>
          <MarketToolbar showGiftFilters={false} />
          {filteredCompactAssets.length === 0 ? (
            <EmptyMascot
              title="You have no NFTs yet."
              subtitle="Connect your TON wallet to view active rentals and collectibles."
              actionLabel="Browse Market"
              onAction={() => setBottomTab('market')}
            />
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {filteredCompactAssets.map((item) =>
                item.kind === 'gift' ? (
                  <GiftCard key={item.id} gift={item} viewMode="grid" />
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openItemDetail(item)}
                    className="p-4 rounded-2xl bg-[#1A1A1E] border border-white/10 text-left"
                  >
                    <div className="text-sm font-bold text-white">
                      {item.kind === 'number' ? item.phoneNumber : item.handle}
                    </div>
                    <div className="mt-1 text-xs text-[#8E8E93] tabular-nums">
                      {formatCryptoPrice(item.price)} GRAM
                    </div>
                  </button>
                )
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
