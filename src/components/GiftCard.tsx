import React from 'react';
import { Check, Heart, MoreHorizontal, Link2, ShoppingCart, Tag } from 'lucide-react';
import { GiftItem } from '../types/marketplace';
import { useAppStore } from '../store/useAppStore';
import { formatCryptoPrice } from '../utils/fees';
import { hapticImpact, hapticSelection } from '../utils/telegram';
import { CurrencyIcon } from './CurrencyIcon';
import { GiftArtwork } from './GiftArtwork';

interface GiftCardProps {
  gift: GiftItem;
  viewMode: 'grid' | 'list';
}

export const GiftCard: React.FC<GiftCardProps> = ({ gift, viewMode }) => {
  const openItemDetail = useAppStore((s) => s.openItemDetail);
  const favorites = useAppStore((s) => s.favorites);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const selectMode = useAppStore((s) => s.selectMode);
  const selectedIds = useAppStore((s) => s.selectedIds);
  const toggleSelectedId = useAppStore((s) => s.toggleSelectedId);
  const addToCart = useAppStore((s) => s.addToCart);
  const openMakeOffer = useAppStore((s) => s.openMakeOffer);
  const openCheckoutOrConnect = useAppStore((s) => s.openCheckoutOrConnect);
  const pushToast = useAppStore((s) => s.pushToast);

  const [menuOpen, setMenuOpen] = React.useState(false);

  const isLiked = favorites.includes(gift.id);
  const isSelected = selectedIds.includes(gift.id);

  const handleCardPress = () => {
    hapticImpact('light');
    if (selectMode) {
      toggleSelectedId(gift.id);
      return;
    }
    openItemDetail(gift);
  };

  if (viewMode === 'list') {
    return (
      <div
        onClick={handleCardPress}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && handleCardPress()}
        className={`flex items-center gap-3.5 p-2.5 rounded-2xl bg-[#1A1A1E] border transition-colors cursor-pointer ${
          isSelected ? 'border-[#2F6BFF]' : 'border-white/[0.06] hover:border-white/15'
        }`}
      >
        <div className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0">
          <GiftArtwork
            lottieKey={gift.lottieKey}
            slug={gift.slug}
            accentColor={gift.accentColor}
            backdropColor={gift.backdrop.color}
            backdropSecondaryColor={gift.backdrop.secondaryColor}
            symbolIconKey={gift.symbol.iconKey}
            size="sm"
            className="w-full h-full"
          />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold text-white truncate">
              {gift.name} #{gift.number}
            </h3>
          </div>
          <p className="text-xs text-[#8E8E93] mt-0.5 truncate">
            {gift.model.name} · {gift.backdrop.name} · {gift.giftType}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold text-white tabular-nums">
              <CurrencyIcon currency="GRAM" size={16} />
              <span>
                {gift.rentPricePerDay
                  ? `${formatCryptoPrice(gift.rentPricePerDay)}/day`
                  : formatCryptoPrice(gift.price)}
              </span>
            </div>
            <span className="text-[11px] font-medium text-emerald-400">
              For Rent
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              toggleFavorite(gift.id);
            }}
            aria-label="Toggle favorite"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#8E8E93] hover:text-white hover:bg-white/5"
          >
            <Heart
              size={17}
              className={isLiked ? 'fill-rose-500 text-rose-500' : ''}
            />
          </button>
          <button
            type="button"
            onClick={() => {
              hapticImpact('medium');
              openCheckoutOrConnect({
                source: 'quick',
                items: [
                  {
                    item: gift,
                    mode: gift.saleType === 'for_rent' ? 'rent' : 'buy',
                    rentDays: gift.rentMinDays ?? 2,
                  },
                ],
              });
            }}
            className="px-3 py-1.5 rounded-xl bg-[#2F6BFF] hover:bg-[#4279FF] text-xs font-semibold text-white"
          >
            Rent
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col relative">
      {/* Card Container */}
      <div
        onClick={handleCardPress}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && handleCardPress()}
        className={`group rounded-2xl bg-[#1B1B1E] border overflow-hidden transition-all cursor-pointer ${
          isSelected
            ? 'border-[#2F6BFF] ring-2 ring-[#2F6BFF]/30'
            : 'border-white/[0.06] hover:border-white/15'
        }`}
      >
        {/* Animated Gift Artwork */}
        <div className="relative aspect-square w-full overflow-hidden">
          <GiftArtwork
            lottieKey={gift.lottieKey}
            slug={gift.slug}
            accentColor={gift.accentColor}
            backdropColor={gift.backdrop.color}
            backdropSecondaryColor={gift.backdrop.secondaryColor}
            symbolIconKey={gift.symbol.iconKey}
            size="md"
            className="w-full h-full group-hover:scale-[1.02] transition-transform duration-300"
          />

          {/* Top-left selection checkbox when in select mode */}
          {selectMode && (
            <div
              className={`absolute top-2.5 left-2.5 z-20 w-6 h-6 rounded-lg flex items-center justify-center border transition-colors ${
                isSelected
                  ? 'bg-[#2F6BFF] border-[#2F6BFF] text-white'
                  : 'bg-black/45 border-white/40 text-transparent'
              }`}
            >
              <Check size={14} strokeWidth={3} />
            </div>
          )}

          {/* Bottom-left offchain / rent overlay */}
          <div className="absolute bottom-2 left-2.5 z-20 flex items-center gap-1.5">
            {gift.giftType === 'offchain' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white drop-shadow">
                <span className="w-4 h-4 rounded-full bg-white/90 text-[#121212] inline-flex items-center justify-center text-[9px] font-bold">
                  ⊘
                </span>
                offchain
              </span>
            ) : gift.saleType === 'for_rent' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/85 text-white text-[10px] font-semibold backdrop-blur-sm">
                For Rent
              </span>
            ) : null}
          </div>
        </div>

        {/* Heart & "..." Action Strip */}
        <div
          className="flex items-center justify-between px-3 h-10 bg-[#1F1F23]"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              toggleFavorite(gift.id);
            }}
            aria-label={isLiked ? 'Remove from favorites' : 'Add to favorites'}
            className="w-8 h-8 -ml-1 rounded-lg flex items-center justify-center text-[#8E8E93] hover:text-white transition-colors"
          >
            <Heart
              size={17}
              className={isLiked ? 'fill-rose-500 text-rose-500' : ''}
            />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                hapticImpact('light');
                setMenuOpen((v) => !v);
              }}
              aria-label="More gift actions"
              className="w-8 h-8 -mr-1 rounded-lg flex items-center justify-center text-[#8E8E93] hover:text-white transition-colors"
            >
              <MoreHorizontal size={18} />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 bottom-9 w-40 rounded-2xl bg-[#25252B] border border-white/10 shadow-2xl p-1.5 z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      addToCart(
                        gift,
                        gift.saleType === 'for_rent' ? 'rent' : 'buy',
                        gift.rentMinDays ?? 2
                      );
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-white hover:bg-white/10"
                  >
                    <ShoppingCart size={14} />
                    Add to Cart
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      openMakeOffer(gift);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Tag size={14} />
                    Make Offer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigator.clipboard?.writeText(window.location.href);
                      pushToast('Gift link copied', 'info');
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Link2 size={14} />
                    Copy Link
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Title & Price below card */}
      <button
        type="button"
        onClick={handleCardPress}
        className="mt-2 px-0.5 text-left focus:outline-none"
      >
        <div className="text-[14px] font-medium text-white/95 truncate">
          {gift.name} #{gift.number}
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          <CurrencyIcon currency="GRAM" size={17} />
          <span className="text-[15px] font-bold text-white tabular-nums">
            {gift.rentPricePerDay
              ? `${formatCryptoPrice(gift.rentPricePerDay)}/d`
              : formatCryptoPrice(gift.price)}
          </span>
        </div>
      </button>
    </div>
  );
};
