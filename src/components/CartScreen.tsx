import React from 'react';
import { Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { calculateCheckoutBreakdown, formatCryptoPrice } from '../utils/fees';
import { hapticImpact } from '../utils/telegram';
import { CurrencyIcon } from './CurrencyIcon';
import { EmptyMascot } from './EmptyMascot';
import { GiftArtwork } from './GiftArtwork';

export const CartScreen: React.FC = () => {
  const cart = useAppStore((s) => s.cart);
  const removeFromCart = useAppStore((s) => s.removeFromCart);
  const clearCart = useAppStore((s) => s.clearCart);
  const setBottomTab = useAppStore((s) => s.setBottomTab);
  const openItemDetail = useAppStore((s) => s.openItemDetail);
  const openCheckoutOrConnect = useAppStore((s) => s.openCheckoutOrConnect);

  if (cart.length === 0) {
    return (
      <div className="pt-2 pb-8">
        <h1 className="text-3xl font-bold text-white tracking-tight">Cart</h1>
        <div className="mt-10">
          <EmptyMascot
            title="There's nothing here yet"
            subtitle="Add Gifts, Anonymous Numbers, or Usernames to checkout in a single batch."
            actionLabel="Explore Market"
            onAction={() => setBottomTab('market')}
          />
        </div>
      </div>
    );
  }

  const primaryCurrency = cart[0]?.item.currency ?? 'TON';
  const subtotal = cart.reduce((acc, entry) => {
    const unit =
      entry.mode === 'rent'
        ? (entry.item.rentPricePerDay ?? entry.item.price * 0.015) *
          (entry.rentDays ?? 2)
        : entry.item.price;
    return acc + unit;
  }, 0);

  const breakdown = calculateCheckoutBreakdown(subtotal, primaryCurrency);

  return (
    <div className="space-y-4 pb-8 pt-2">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-white tracking-tight">
          Cart <span className="text-lg text-[#8E8E93]">({cart.length})</span>
        </h1>
        <button
          type="button"
          onClick={() => {
            hapticImpact('light');
            clearCart();
          }}
          className="text-xs font-semibold text-rose-400 hover:text-rose-300"
        >
          Clear All
        </button>
      </div>

      <div className="space-y-2.5">
        {cart.map((entry) => {
          const item = entry.item;
          const title =
            item.kind === 'gift'
              ? `${item.name} #${item.number}`
              : item.kind === 'number'
                ? item.phoneNumber
                : item.handle;
          const linePrice =
            entry.mode === 'rent'
              ? (item.rentPricePerDay ?? item.price * 0.015) * (entry.rentDays ?? 2)
              : item.price;

          return (
            <div
              key={entry.id}
              onClick={() => openItemDetail(item)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && openItemDetail(item)}
              className="p-3 rounded-2xl bg-[#1A1A1E] border border-white/[0.06] flex items-center gap-3 cursor-pointer"
            >
              <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-white/10">
                {item.kind === 'gift' ? (
                  <GiftArtwork
                    lottieKey={item.lottieKey}
                    accentColor={item.accentColor}
                    backdropColor={item.backdrop.color}
                    backdropSecondaryColor={item.backdrop.secondaryColor}
                    size="sm"
                    className="w-full h-full"
                  />
                ) : (
                  <div className="w-full h-full bg-[#243B6B] flex items-center justify-center">
                    <CurrencyIcon currency={item.currency} size={22} />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-white truncate">
                  {title}
                </div>
                <div className="text-xs text-[#8E8E93] mt-0.5">
                  {entry.mode === 'rent'
                    ? `Rent · ${entry.rentDays ?? 2} days`
                    : 'Instant Buy'}{' '}
                  · {item.marketplace}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-white tabular-nums">
                  <CurrencyIcon currency={item.currency} size={15} />
                  <span>{formatCryptoPrice(linePrice)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  hapticImpact('light');
                  removeFromCart(entry.id);
                }}
                aria-label={`Remove ${title} from cart`}
                className="w-10 h-10 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 text-[#8E8E93] hover:text-rose-400 flex items-center justify-center transition-colors"
              >
                <Trash2 size={17} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Checkout Breakdown Card (with 2% Fee) */}
      <div className="rounded-2xl bg-[#1A1A1E] border border-white/[0.07] p-4 space-y-2.5 text-sm">
        <div className="flex justify-between">
          <span className="text-[#8E8E93]">Subtotal</span>
          <span className="font-semibold text-white tabular-nums">
            {formatCryptoPrice(breakdown.basePrice)} {breakdown.currency}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#8E8E93]">Acquisition Fee (2%)</span>
          <span className="font-semibold text-white tabular-nums">
            {formatCryptoPrice(breakdown.platformFee)} {breakdown.currency}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#8E8E93]">Network Fee</span>
          <span className="font-semibold text-white tabular-nums">
            {breakdown.networkFee} TON
          </span>
        </div>
        <div className="pt-2.5 border-t border-white/[0.07] flex justify-between text-base font-bold">
          <span className="text-white">Total</span>
          <span className="text-white tabular-nums">
            {formatCryptoPrice(breakdown.totalPayable)} {breakdown.currency}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          hapticImpact('medium');
          openCheckoutOrConnect({
            source: 'cart',
            items: cart.map((c) => ({
              item: c.item,
              mode: c.mode,
              rentDays: c.rentDays,
            })),
          });
        }}
        className="w-full h-12 rounded-2xl bg-[#2F6BFF] hover:bg-[#4279FF] text-white font-semibold text-[15px] shadow-lg shadow-[#2F6BFF]/25 transition-colors"
      >
        Checkout {cart.length} {cart.length === 1 ? 'Item' : 'Items'}
      </button>
    </div>
  );
};
