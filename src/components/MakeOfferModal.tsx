import React, { useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { CurrencyCode } from '../types/marketplace';
import { formatCryptoPrice, toUsd } from '../utils/fees';
import { hapticImpact, hapticSelection } from '../utils/telegram';
import { CurrencyIcon } from './CurrencyIcon';
import { GiftArtwork } from './GiftArtwork';

export const MakeOfferModal: React.FC = () => {
  const activeSheet = useAppStore((s) => s.activeSheet);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const offerTargetItem = useAppStore((s) => s.offerTargetItem);
  const submitOffer = useAppStore((s) => s.submitOffer);

  const [currency, setCurrency] = useState<CurrencyCode>('GRAM');
  const [price, setPrice] = useState('');
  const [duration, setDuration] = useState('24');
  const [durationUnit, setDurationUnit] = useState<'Hours' | 'Days'>('Hours');

  if (activeSheet !== 'make-offer' || !offerTargetItem) return null;

  const title =
    offerTargetItem.kind === 'gift'
      ? `${offerTargetItem.name} #${offerTargetItem.number}`
      : offerTargetItem.kind === 'number'
        ? offerTargetItem.phoneNumber
        : offerTargetItem.handle;

  const subtitle =
    offerTargetItem.kind === 'gift'
      ? offerTargetItem.collectionName
      : offerTargetItem.kind === 'number'
        ? 'Anonymous Numbers'
        : 'Telegram Usernames';

  const numericPrice = parseFloat(price);
  const valid = !Number.isNaN(numericPrice) && numericPrice > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    hapticImpact('medium');
    submitOffer({
      itemId: offerTargetItem.id,
      itemTitle: title,
      itemKind: offerTargetItem.kind,
      currency,
      amount: numericPrice,
      durationValue: Math.max(1, parseInt(duration, 10) || 24),
      durationUnit,
    });
    setPrice('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#151821] border border-white/10 p-5 space-y-4"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">Make Offer</h2>
          <button
            type="button"
            onClick={() => setActiveSheet('none')}
            aria-label="Close Make Offer"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Item Summary Box */}
        <div className="rounded-2xl bg-[#1D222E] border border-white/[0.07] p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-white/10">
              {offerTargetItem.kind === 'gift' ? (
                <GiftArtwork
                  lottieKey={offerTargetItem.lottieKey}
                  accentColor={offerTargetItem.accentColor}
                  backdropColor={offerTargetItem.backdrop.color}
                  backdropSecondaryColor={offerTargetItem.backdrop.secondaryColor}
                  size="sm"
                  className="w-full h-full"
                />
              ) : (
                <div className="w-full h-full bg-[#243B6B] flex items-center justify-center">
                  <CurrencyIcon currency={offerTargetItem.currency} size={22} />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{title}</div>
              <div className="text-xs text-[#8E8E93] truncate">{subtitle}</div>
            </div>
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <div className="flex items-center justify-end gap-1 text-sm font-bold text-white">
              <CurrencyIcon currency={offerTargetItem.currency} size={14} />
              <span>
                {offerTargetItem.floorPrice !== null
                  ? formatCryptoPrice(offerTargetItem.floorPrice)
                  : '—'}
              </span>
              {offerTargetItem.floorPrice !== null && (
                <span className="text-xs font-normal text-[#8E8E93]">
                  ~${toUsd(offerTargetItem.floorPrice, offerTargetItem.currency)}
                </span>
              )}
            </div>
            <div className="text-xs text-[#8E8E93]">Floor</div>
          </div>
        </div>

        {/* Currency Selector */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-white">Currency</label>
          <div className="grid grid-cols-2 gap-2.5">
            {(['GRAM', 'USDT'] as const).map((curr) => {
              const selected = currency === curr;
              return (
                <button
                  key={curr}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setCurrency(curr);
                  }}
                  className={`h-12 px-3.5 rounded-2xl border flex items-center gap-2.5 transition-colors ${
                    selected
                      ? 'bg-[#1A2438] border-[#3898FF] text-white'
                      : 'bg-[#1B1F29] border-white/[0.06] text-white/80'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      selected ? 'border-[#3898FF]' : 'border-[#8E8E93]'
                    }`}
                  >
                    {selected && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#3898FF]" />
                    )}
                  </span>
                  <CurrencyIcon currency={curr} size={18} />
                  <span className="text-sm font-semibold">{curr}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Price Input */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-white">
            Price for NFT
          </label>
          <div className="h-12 px-3.5 rounded-2xl bg-[#1D222D] border border-white/[0.06] focus-within:border-[#3898FF] flex items-center gap-2.5">
            <CurrencyIcon currency={currency} size={18} />
            <input
              type="number"
              min="0.01"
              step="any"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder={currency}
              className="w-full bg-transparent text-white text-sm font-medium placeholder-[#8E8E93] tabular-nums focus:outline-none"
            />
          </div>
        </div>

        {/* Duration Input */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-white">Duration</label>
          <div className="h-12 px-3.5 rounded-2xl bg-[#1D222D] border border-white/[0.06] flex items-center justify-between gap-2">
            <input
              type="number"
              min="1"
              max={durationUnit === 'Hours' ? 72 : 3}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="3 days max."
              className="w-full bg-transparent text-white text-sm font-medium placeholder-[#8E8E93] tabular-nums focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setDurationUnit((u) => (u === 'Hours' ? 'Days' : 'Hours'));
                setDuration((prev) =>
                  durationUnit === 'Hours' ? '3' : prev === '3' ? '24' : prev
                );
              }}
              className="inline-flex items-center gap-1 text-sm font-semibold text-white shrink-0"
            >
              <span>{durationUnit}</span>
              <ChevronDown size={15} className="text-[#8E8E93]" />
            </button>
          </div>
        </div>

        {/* Submit CTA */}
        <button
          type="submit"
          disabled={!valid}
          className={`w-full h-12 rounded-2xl text-sm font-semibold transition-colors ${
            valid
              ? 'bg-[#2F6BFF] hover:bg-[#4279FF] text-white'
              : 'bg-[#2F6BFF]/45 text-white/60 cursor-not-allowed'
          }`}
        >
          Make Offer
        </button>

        {/* Other Params */}
        <div className="space-y-2 pt-1">
          <div className="text-sm font-bold text-white">Other params</div>
          <div className="rounded-2xl bg-[#1A1E27] border border-white/[0.06] p-3.5 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-white font-medium">Marketplace fee</span>
              <span className="text-white font-semibold tabular-nums">2%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-white font-medium">Royalty</span>
              <span className="text-white font-semibold">No</span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
