import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUp,
  Bell,
  Check,
  ChevronRight,
  Copy,
  Minus,
  Plus,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { apiDataProvider, parseAttrNanoPrice } from '../data/DataProvider';
import { MarketplaceItem } from '../types/marketplace';
import { useAppStore } from '../store/useAppStore';
import {
  formatCryptoPrice,
  roundCrypto,
  shortenAddress,
  toUsd,
} from '../utils/fees';
import { hapticImpact, hapticSelection } from '../utils/telegram';
import { CurrencyIcon, NetworkIcon } from './CurrencyIcon';
import { GiftArtwork } from './GiftArtwork';

interface ItemDetailPageProps {
  item: MarketplaceItem;
}

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const TelegramNftPreview: React.FC<{
  kind: 'username' | 'number';
  label: string;
}> = ({ kind, label }) => {
  const [failed, setFailed] = useState(false);

  const imgUrl =
    kind === 'number'
      ? (() => {
          const digits = label.replace(/\D/g, '');
          return digits ? `https://nft.fragment.com/number/${digits}.webp` : '';
        })()
      : (() => {
          const slug = label.replace(/^@/, '').trim().toLowerCase();
          return slug ? `https://nft.fragment.com/username/${encodeURIComponent(slug)}.webp` : '';
        })();

  useEffect(() => {
    setFailed(false);
  }, [imgUrl]);

  if (imgUrl && !failed) {
    return (
      <div className="rounded-3xl overflow-hidden aspect-square border border-white/[0.08] shadow-2xl bg-[#1A1C24]">
        <img
          src={imgUrl}
          alt={label}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className="rounded-3xl aspect-square border border-white/10 flex flex-col items-center justify-center p-6 text-center shadow-2xl"
      style={{
        background: 'linear-gradient(135deg, #2AABEE 0%, #229ED9 100%)',
      }}
    >
      <svg viewBox="0 0 24 24" className="w-16 h-16 text-white drop-shadow" fill="currentColor" aria-hidden="true">
        <path d="M21.9 4.6c.2-.9-.6-1.6-1.4-1.3L2.8 10.1c-.9.3-.8 1.6.1 1.9l4.6 1.4 1.8 5.5c.3.8 1.3 1 1.8.3l2.6-2.8 4.8 3.5c.7.5 1.7.1 1.9-.7l1.5-14.6ZM9.5 13.3l7.8-4.9c.2-.1.4.2.2.3l-6.4 5.9-.3 3.2-1.3-4.5Z" />
      </svg>
      <div className="mt-5 text-2xl sm:text-3xl font-bold text-white tracking-tight tabular-nums break-all">
        {label}
      </div>
      <div className="mt-2 text-xs font-medium text-white/85">
        {kind === 'number'
          ? 'Anonymous Telegram Number NFT'
          : 'Telegram Collectible Username NFT'}
      </div>
    </div>
  );
};

export const ItemDetailPage: React.FC<ItemDetailPageProps> = ({ item }) => {
  const closeItemDetail = useAppStore((s) => s.closeItemDetail);
  const setMarketSubTab = useAppStore((s) => s.setMarketSubTab);
  const setBottomTab = useAppStore((s) => s.setBottomTab);
  const setFilters = useAppStore((s) => s.setFilters);
  const resetFilters = useAppStore((s) => s.resetFilters);
  const openCheckoutOrConnect = useAppStore((s) => s.openCheckoutOrConnect);
  const pushToast = useAppStore((s) => s.pushToast);

  const minDays = Math.max(1, item.rentMinDays ?? 1);
  const maxDays = Math.max(minDays, item.rentMaxDays ?? 30);

  const [rentDays, setRentDays] = useState(minDays);
  const [detailsTab, setDetailsTab] = useState<'details' | 'deal-info'>('details');
  const [historyTab, setHistoryTab] = useState<'sales' | 'offers' | 'rents'>('rents');
  const [alertEnabled, setAlertEnabled] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setRentDays(minDays);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [item.id, minDays]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Load real Marketapp attribute floors & changes.tg backdrop colors for gifts
  const { data: attrData } = useQuery({
    queryKey: [
      'item-attributes',
      item.kind === 'gift' ? item.collectionId || item.collectionName || item.name : 'none',
    ],
    queryFn: () =>
      item.kind === 'gift'
        ? apiDataProvider.getAttributesByGift(
            item.collectionName || item.name,
            item.collectionId || undefined
          )
        : Promise.resolve(null),
    enabled: item.kind === 'gift',
    staleTime: 60_000,
  });

  const enrichedTraits = useMemo(() => {
    if (item.kind !== 'gift') return null;

    const findAttrInfo = (traitType: string, valueName: string) => {
      if (!attrData || !valueName || valueName === '—') return null;
      const group = attrData.attributes.find(
        (g) => g.trait_type.toLowerCase() === traitType.toLowerCase()
      );
      const hit = group?.values.find((v) => normalize(v.value) === normalize(valueName));
      if (!hit) return null;
      return {
        floor: parseAttrNanoPrice(hit.floor),
        rentFloor: parseAttrNanoPrice(hit.rent_floor),
        perc: hit.perc,
      };
    };

    const backdropColors = attrData?.backdrops?.find(
      (b) => normalize(b.name) === normalize(item.backdrop.name)
    )?.hex;

    const modelInfo = findAttrInfo('model', item.model.name);
    const backdropInfo = findAttrInfo('backdrop', item.backdrop.name);
    const symbolInfo = findAttrInfo('symbol', item.symbol.name);

    return {
      giftName: attrData?.giftName || item.collectionName || item.name,
      collectionAddress: attrData?.collectionAddress || item.collectionId,
      modelFloor: item.model.floorPrice ?? modelInfo?.floor ?? null,
      modelRarity: item.model.rarityPercent ?? modelInfo?.perc ?? null,
      backdropFloor: item.backdrop.floorPrice ?? backdropInfo?.floor ?? null,
      backdropRarity: item.backdrop.rarityPercent ?? backdropInfo?.perc ?? null,
      backdropCenter: backdropColors?.centerColor || item.backdrop.color || '#252834',
      backdropEdge: backdropColors?.edgeColor || item.backdrop.secondaryColor || '#16181F',
      symbolFloor: item.symbol.floorPrice ?? symbolInfo?.floor ?? null,
      symbolRarity: item.symbol.rarityPercent ?? symbolInfo?.perc ?? null,
    };
  }, [item, attrData]);

  const title =
    item.kind === 'gift'
      ? `${item.name} #${item.number}`
      : item.kind === 'number'
        ? item.phoneNumber
        : item.handle;

  const rentRatePerDay = item.rentPricePerDay ?? roundCrypto(item.price, 4);
  const rentSubtotal = roundCrypto(rentRatePerDay * rentDays, 4);
  const serviceFee = roundCrypto(rentSubtotal * 0.02, 4);
  const rentTotal = roundCrypto(rentSubtotal + serviceFee, 4);

  const handleCopy = (key: string, value: string, label: string) => {
    hapticImpact('light');
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedKey(key);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1800);
    pushToast(`${label} copied`, 'success');
  };

  const handleShare = () => {
    hapticImpact('light');
    const shareUrl = window.location.href;
    const shareText = `Rent ${title} on Acquisition`;
    const tgShareUrl = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;

    const tgWebApp = window.Telegram?.WebApp as
      | { openTelegramLink?: (url: string) => void }
      | undefined;

    if (tgWebApp?.openTelegramLink) {
      tgWebApp.openTelegramLink(tgShareUrl);
      return;
    }

    if (navigator.share) {
      void navigator.share({ title, text: shareText, url: shareUrl }).catch(() => {});
      return;
    }

    handleCopy('share', shareUrl, 'Share link');
  };

  const applyAttributeFilter = (patch: {
    collections?: string[];
    models?: string[];
    backdrops?: string[];
    symbols?: string[];
  }) => {
    hapticImpact('light');
    resetFilters();
    setFilters(patch);
    setBottomTab('market');
    setMarketSubTab('gifts');
    closeItemDetail();
  };

  const filteredHistory = item.history.filter((ev) => {
    if (historyTab === 'sales') return ev.type === 'sale' || ev.type === 'list' || ev.type === 'mint';
    if (historyTab === 'offers') return ev.type === 'offer';
    return ev.type === 'rent';
  });

  const giftSlug =
    item.kind === 'gift'
      ? item.slug || `${(item.name || '').toLowerCase().replace(/[^a-z0-9]/g, '')}-${item.number}`
      : undefined;

  return (
    <div className="pb-24 space-y-5">
      {/* Main Responsive Split: Artwork + Core Rent Actions */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Big Preview: Gifts autoplay looping Lottie; Usernames/Numbers show real Fragment NFT image */}
        <div className="md:col-span-5">
          {item.kind === 'gift' ? (
            <div className="rounded-3xl overflow-hidden aspect-square border border-white/[0.08] shadow-2xl">
              <GiftArtwork
                lottieKey={item.lottieKey}
                slug={giftSlug}
                accentColor={item.accentColor}
                backdropColor={enrichedTraits?.backdropCenter ?? item.backdrop.color}
                backdropSecondaryColor={enrichedTraits?.backdropEdge ?? item.backdrop.secondaryColor}
                symbolIconKey={item.symbol.iconKey}
                size="lg"
                className="w-full h-full"
              />
            </div>
          ) : (
            <TelegramNftPreview kind={item.kind} label={title} />
          )}
        </div>

        {/* Title, Badges, Day Stepper & Single Full-Width Rent Button */}
        <div className="md:col-span-7 space-y-4">
          {/* Title + Copy (tick feedback) & Telegram Share */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight truncate">
                {title}
              </h1>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy('title', title, 'Copied')}
                  aria-label="Copy item title"
                  className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-center text-white/85 transition-colors"
                >
                  {copiedKey === 'title' ? (
                    <Check size={16} className="text-emerald-400" strokeWidth={2.6} />
                  ) : (
                    <Copy size={16} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Share on Telegram"
                  className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-center text-white/85 transition-colors"
                >
                  <Share2 size={16} />
                </button>
              </div>
            </div>

            {item.kind === 'gift' ? (
              <button
                type="button"
                onClick={() => {
                  const colId = enrichedTraits?.collectionAddress || item.collectionId;
                  if (colId) applyAttributeFilter({ collections: [colId] });
                }}
                className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#3B82F6] hover:text-[#60A5FA]"
              >
                <span>{item.collectionName || item.name}</span>
                <ChevronRight size={15} />
              </button>
            ) : (
              <div className="mt-1.5 text-sm font-medium text-[#3B82F6]">
                {item.kind === 'number' ? 'Anonymous Numbers' : 'Telegram Usernames'}
              </div>
            )}
          </div>

          {/* Status Badges + Bell */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-500/20 text-emerald-300">
                For Rent
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#222733] text-xs font-semibold text-[#93C5FD]">
                <NetworkIcon network="ton" size={13} />
                <span>TON</span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setAlertEnabled((v) => !v);
                pushToast(
                  alertEnabled ? 'Alerts muted' : 'Rent alerts enabled',
                  'info'
                );
              }}
              aria-label="Toggle item alerts"
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                alertEnabled
                  ? 'bg-[#2F6BFF] text-white'
                  : 'bg-[#1D2433] text-[#60A5FA] hover:bg-[#252E42]'
              }`}
            >
              <Bell size={16} />
            </button>
          </div>

          {/* Rent Pricing Breakdown Card */}
          <div className="rounded-2xl bg-[#191C24] border border-white/[0.06] p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3 text-xs font-medium text-[#8E8E93]">
              <div>Price per day</div>
              <div>Period (Days)</div>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center pt-1 border-t border-white/[0.06]">
              <div className="flex items-center gap-1.5 flex-wrap tabular-nums min-w-0">
                <CurrencyIcon currency="GRAM" size={18} />
                <span className="text-base sm:text-lg font-bold text-white break-all min-w-0">
                  {formatCryptoPrice(rentRatePerDay)}
                </span>
                <span className="text-xs text-[#8E8E93] break-all min-w-0">
                  ~${toUsd(rentRatePerDay, item.currency)}
                </span>
              </div>

              <div className="text-sm sm:text-base font-bold text-white tabular-nums min-w-0 break-words">
                {minDays} – {maxDays}
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.06] space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2 text-[#8E8E93] min-w-0">
                <span className="min-w-0 truncate">
                  Rental ({rentDays} {rentDays === 1 ? 'day' : 'days'})
                </span>
                <span className="inline-flex items-center justify-end gap-1 flex-wrap text-right text-white/90 font-medium tabular-nums min-w-0 break-all">
                  <CurrencyIcon currency="GRAM" size={12} />
                  <span>{formatCryptoPrice(rentSubtotal)}</span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[#8E8E93] min-w-0">
                <span className="min-w-0 truncate">Service fee (2%)</span>
                <span className="inline-flex items-center justify-end gap-1 flex-wrap text-right text-white/90 font-medium tabular-nums min-w-0 break-all">
                  <CurrencyIcon currency="GRAM" size={12} />
                  <span>{formatCryptoPrice(serviceFee)}</span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06] text-sm font-bold text-white min-w-0">
                <span className="shrink-0">Total</span>
                <span className="inline-flex items-center justify-end gap-1.5 flex-wrap text-right tabular-nums min-w-0 break-all">
                  <CurrencyIcon currency="GRAM" size={14} />
                  <span>{formatCryptoPrice(rentTotal)} GRAM</span>
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2 pt-1 text-xs text-[#8E8E93] leading-relaxed">
              <RefreshCw size={14} className="mt-0.5 shrink-0 text-[#8E8E93]" />
              <span>
                Auto re-list. This NFT becomes available again automatically after
                your rental period ends.
              </span>
            </div>
          </div>

          {/* Day Stepper */}
          <div className="h-12 rounded-2xl bg-[#1B1F2A] border border-white/[0.07] flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setRentDays((d) => Math.max(minDays, d - 1));
              }}
              disabled={rentDays <= minDays}
              aria-label="Decrease rental days"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white/80 hover:bg-white/10 disabled:opacity-30"
            >
              <Minus size={18} />
            </button>
            <div className="text-sm font-bold text-white tabular-nums">
              {rentDays} {rentDays === 1 ? 'day' : 'days'}
            </div>
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setRentDays((d) => Math.min(maxDays, d + 1));
              }}
              disabled={rentDays >= maxDays}
              aria-label="Increase rental days"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white/80 hover:bg-white/10 disabled:opacity-30"
            >
              <Plus size={18} />
            </button>
          </div>

          {/* ONE big full-width Rent button (no Buy button) */}
          <button
            type="button"
            onClick={() => {
              hapticImpact('medium');
              openCheckoutOrConnect({
                source: 'detail',
                items: [{ item, mode: 'rent', rentDays }],
              });
            }}
            className="w-full min-h-[52px] px-3 py-2 rounded-2xl bg-[#2F6BFF] hover:bg-[#4279FF] active:scale-[0.99] text-white font-semibold text-[15px] sm:text-[16px] flex items-center justify-center flex-wrap gap-x-1.5 gap-y-0.5 text-center transition-all shadow-lg shadow-[#2F6BFF]/30 overflow-hidden"
          >
            <span className="shrink-0">Rent for</span>
            <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
              <CurrencyIcon currency="GRAM" size={18} />
              <span className="tabular-nums truncate">{formatCryptoPrice(rentTotal)} GRAM</span>
            </span>
          </button>

          {/* Network Fee Note */}
          <p className="text-xs text-[#8E8E93] text-center leading-relaxed px-2">
            Total includes the 2% Acquisition fee. A small refundable TON network gas
            amount is attached by your wallet at signing.
          </p>
        </div>
      </div>

      {/* Owner / Collection / NFT Address Card */}
      <div className="rounded-2xl bg-[#191C24] border border-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
        <div className="px-4 py-3.5 flex items-center justify-between gap-2 min-w-0">
          <span className="text-sm font-semibold text-white shrink-0">Owner</span>
          <button
            type="button"
            onClick={() => handleCopy('owner', item.ownerAddress, 'Owner address')}
            className="min-w-0 inline-flex items-center justify-end gap-1.5 text-sm font-medium text-[#3B82F6] hover:text-[#60A5FA] tabular-nums"
          >
            <span className="font-mono truncate">{shortenAddress(item.ownerAddress, 4, 4)}</span>
            {copiedKey === 'owner' ? (
              <Check size={14} className="text-emerald-400 shrink-0" strokeWidth={2.6} />
            ) : (
              <Copy size={14} className="shrink-0" />
            )}
          </button>
        </div>

        <div className="px-4 py-3.5 flex items-center justify-between gap-2 min-w-0">
          <span className="text-sm font-semibold text-white shrink-0">Collection</span>
          <button
            type="button"
            onClick={() => {
              if (item.kind === 'gift') {
                const colId = enrichedTraits?.collectionAddress || item.collectionId;
                if (colId) applyAttributeFilter({ collections: [colId] });
              } else {
                closeItemDetail();
              }
            }}
            className="min-w-0 inline-flex items-center justify-end gap-1 text-sm font-medium text-[#3B82F6] hover:text-[#60A5FA]"
          >
            <span className="truncate">
              {item.kind === 'gift'
                ? item.collectionName || item.name
                : item.kind === 'number'
                  ? 'Anonymous Numbers'
                  : 'Telegram Usernames'}
            </span>
            <ChevronRight size={15} className="shrink-0" />
          </button>
        </div>

        <div className="px-4 py-3.5 flex items-center justify-between gap-2 min-w-0">
          <span className="text-sm font-semibold text-white shrink-0">NFT address</span>
          <button
            type="button"
            onClick={() => handleCopy('nft', item.nftAddress, 'NFT address')}
            className="min-w-0 inline-flex items-center justify-end gap-1.5 text-sm font-medium text-[#3B82F6] hover:text-[#60A5FA] tabular-nums"
          >
            <span className="font-mono truncate">{shortenAddress(item.nftAddress, 4, 4)}</span>
            {copiedKey === 'nft' ? (
              <Check size={14} className="text-emerald-400 shrink-0" strokeWidth={2.6} />
            ) : (
              <Copy size={14} className="shrink-0" />
            )}
          </button>
        </div>
      </div>

      {/* Details & Deal Info Tabs */}
      <div className="space-y-3">
        <div className="flex items-center gap-6 border-b border-white/[0.08]">
          {(
            [
              { id: 'details', label: 'Details' },
              { id: 'deal-info', label: 'Deal Info' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                hapticSelection();
                setDetailsTab(t.id);
              }}
              className={`py-2.5 text-base font-semibold border-b-2 transition-colors ${
                detailsTab === t.id
                  ? 'border-[#3B82F6] text-white'
                  : 'border-transparent text-[#8E8E93] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {detailsTab === 'details' ? (
          <div className="space-y-3">
            {/* Floor Box */}
            <div className="rounded-2xl bg-[#191C24] border border-white/[0.06] px-4 py-3.5 flex items-center justify-between gap-2 min-w-0 overflow-hidden">
              <span className="text-sm font-semibold text-white shrink-0">Floor</span>
              <div className="min-w-0 flex items-center justify-end gap-1.5 flex-wrap tabular-nums">
                <CurrencyIcon currency="GRAM" size={16} />
                <span className="text-sm sm:text-base font-bold text-white break-all min-w-0">
                  {item.floorPrice !== null ? formatCryptoPrice(item.floorPrice) : '—'}
                </span>
                {item.floorPrice !== null && (
                  <span className="text-xs sm:text-sm text-[#3B82F6] break-all min-w-0">
                    ~${toUsd(item.floorPrice, item.currency)}
                  </span>
                )}
              </div>
            </div>

            {/* Interactive Attribute Rows with Real Marketapp Floors & changes.tg visuals */}
            {item.kind === 'gift' && enrichedTraits && (
              <>
                <div className="rounded-2xl bg-[#191C24] border border-white/[0.06] divide-y divide-white/[0.06] overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      item.model.name !== '—' && applyAttributeFilter({ models: [item.model.name] })
                    }
                    className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-white/[0.03] transition-colors gap-2 min-w-0"
                  >
                    <span className="text-sm font-semibold text-white shrink-0">Model</span>
                    <div className="flex-1 flex items-center justify-end gap-1.5 flex-wrap tabular-nums min-w-0">
                      <span className="text-sm font-medium text-[#3B82F6] truncate max-w-[120px] sm:max-w-[180px]">
                        {item.model.name}
                      </span>
                      {enrichedTraits.modelRarity !== null && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#242B3D] text-[11px] font-semibold text-[#60A5FA] shrink-0">
                          {enrichedTraits.modelRarity}%
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 min-w-0 max-w-full">
                        <CurrencyIcon currency="GRAM" size={14} />
                        <span className="text-sm font-bold text-white break-all">
                          {enrichedTraits.modelFloor !== null
                            ? formatCryptoPrice(enrichedTraits.modelFloor)
                            : '—'}
                        </span>
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      item.backdrop.name !== '—' &&
                      applyAttributeFilter({ backdrops: [item.backdrop.name] })
                    }
                    className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-white/[0.03] transition-colors gap-2 min-w-0"
                  >
                    <span className="text-sm font-semibold text-white shrink-0">Backdrop</span>
                    <div className="flex-1 flex items-center justify-end gap-1.5 flex-wrap tabular-nums min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                        style={{
                          background: `radial-gradient(circle at 35% 35%, ${enrichedTraits.backdropCenter}, ${enrichedTraits.backdropEdge})`,
                        }}
                      />
                      <span className="text-sm font-medium text-[#3B82F6] truncate max-w-[110px] sm:max-w-[170px]">
                        {item.backdrop.name}
                      </span>
                      {enrichedTraits.backdropRarity !== null && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#242B3D] text-[11px] font-semibold text-[#60A5FA] shrink-0">
                          {enrichedTraits.backdropRarity}%
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 min-w-0 max-w-full">
                        <CurrencyIcon currency="GRAM" size={14} />
                        <span className="text-sm font-bold text-white break-all">
                          {enrichedTraits.backdropFloor !== null
                            ? formatCryptoPrice(enrichedTraits.backdropFloor)
                            : '—'}
                        </span>
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      item.symbol.name !== '—' &&
                      applyAttributeFilter({ symbols: [item.symbol.name] })
                    }
                    className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-white/[0.03] transition-colors gap-2 min-w-0"
                  >
                    <span className="text-sm font-semibold text-white shrink-0">Symbol</span>
                    <div className="flex-1 flex items-center justify-end gap-1.5 flex-wrap tabular-nums min-w-0">
                      <span className="text-sm font-medium text-[#3B82F6] truncate max-w-[120px] sm:max-w-[180px]">
                        {item.symbol.name}
                      </span>
                      {enrichedTraits.symbolRarity !== null && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#242B3D] text-[11px] font-semibold text-[#60A5FA] shrink-0">
                          {enrichedTraits.symbolRarity}%
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 min-w-0 max-w-full">
                        <CurrencyIcon currency="GRAM" size={14} />
                        <span className="text-sm font-bold text-white break-all">
                          {enrichedTraits.symbolFloor !== null
                            ? formatCryptoPrice(enrichedTraits.symbolFloor)
                            : '—'}
                        </span>
                      </span>
                    </div>
                  </button>
                </div>

                <div className="text-right text-[11px] text-[#8E8E93]/80 pr-1">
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
              </>
            )}

            {/* Description Card */}
            <div className="rounded-2xl bg-[#191C24] border border-white/[0.06] p-4 space-y-1.5">
              <h3 className="text-sm font-bold text-white">{title}</h3>
              <p className="text-sm text-[#8E8E93] leading-relaxed">
                {item.description}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#191C24] border border-white/[0.06] p-4 space-y-2.5 text-sm overflow-hidden">
            <div className="flex justify-between items-center gap-2 min-w-0">
              <span className="text-[#8E8E93] shrink-0">Marketplace Source</span>
              <span className="font-semibold text-white min-w-0 truncate text-right">{item.marketplace}</span>
            </div>
            <div className="flex justify-between items-center gap-2 min-w-0">
              <span className="text-[#8E8E93] shrink-0">Owner</span>
              <button
                type="button"
                onClick={() => handleCopy('deal-owner', item.ownerAddress, 'Owner address')}
                className="min-w-0 inline-flex items-center justify-end gap-1.5 font-mono text-xs sm:text-sm font-medium text-[#3B82F6] hover:text-[#60A5FA]"
              >
                <span className="truncate">{shortenAddress(item.ownerAddress, 4, 4)}</span>
                {copiedKey === 'deal-owner' ? (
                  <Check size={13} className="text-emerald-400 shrink-0" strokeWidth={2.6} />
                ) : (
                  <Copy size={13} className="shrink-0" />
                )}
              </button>
            </div>
            <div className="flex justify-between items-center gap-2 min-w-0">
              <span className="text-[#8E8E93] shrink-0">NFT address</span>
              <button
                type="button"
                onClick={() => handleCopy('deal-nft', item.nftAddress, 'NFT address')}
                className="min-w-0 inline-flex items-center justify-end gap-1.5 font-mono text-xs sm:text-sm font-medium text-[#3B82F6] hover:text-[#60A5FA]"
              >
                <span className="truncate">{shortenAddress(item.nftAddress, 4, 4)}</span>
                {copiedKey === 'deal-nft' ? (
                  <Check size={13} className="text-emerald-400 shrink-0" strokeWidth={2.6} />
                ) : (
                  <Copy size={13} className="shrink-0" />
                )}
              </button>
            </div>
            <div className="flex justify-between items-center gap-2 min-w-0">
              <span className="text-[#8E8E93] shrink-0">Acquisition Fee</span>
              <span className="font-semibold text-white min-w-0 text-right">2.00%</span>
            </div>
            <div className="flex justify-between items-center gap-2 min-w-0">
              <span className="text-[#8E8E93] shrink-0">Payment Coin</span>
              <span className="inline-flex items-center justify-end gap-1.5 font-semibold text-white min-w-0">
                <CurrencyIcon currency="GRAM" size={15} />
                <span className="truncate">GRAM</span>
              </span>
            </div>
            <div className="flex justify-between items-center gap-2 min-w-0">
              <span className="text-[#8E8E93] shrink-0">Network</span>
              <span className="inline-flex items-center justify-end gap-1.5 font-semibold text-white min-w-0">
                <NetworkIcon network="ton" size={15} />
                <span className="truncate">TON Mainnet</span>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* History Section */}
      <div className="space-y-3 pt-1">
        <h2 className="text-2xl font-bold text-white">History</h2>

        <div className="flex items-center gap-6 border-b border-white/[0.08]">
          {(
            [
              { id: 'rents', label: 'Rents' },
              { id: 'sales', label: 'Sales' },
              { id: 'offers', label: 'Offers' },
            ] as const
          ).map((ht) => (
            <button
              key={ht.id}
              type="button"
              onClick={() => {
                hapticSelection();
                setHistoryTab(ht.id);
              }}
              className={`py-2 text-sm font-semibold border-b-2 transition-colors ${
                historyTab === ht.id
                  ? 'border-[#3B82F6] text-white'
                  : 'border-transparent text-[#8E8E93] hover:text-white'
              }`}
            >
              {ht.label}
            </button>
          ))}
        </div>

        {filteredHistory.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#8E8E93]">
            No {historyTab} recorded yet for this item.
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-12 px-2 text-xs text-[#8E8E93]">
              <div className="col-span-4">Price</div>
              <div className="col-span-2">Type</div>
              <div className="col-span-4">Date</div>
              <div className="col-span-2 text-right">Actor</div>
            </div>
            {filteredHistory.map((ev) => (
              <div
                key={ev.id}
                className="grid grid-cols-12 items-center px-2 py-2.5 rounded-xl bg-[#191C24]/70 text-xs tabular-nums"
              >
                <div className="col-span-4 flex items-center gap-1 flex-wrap font-semibold text-white min-w-0">
                  <CurrencyIcon currency="GRAM" size={14} />
                  <span className="break-all min-w-0">{formatCryptoPrice(ev.price)}</span>
                  <span className="text-[#8E8E93] break-all min-w-0">~${ev.usdValue}</span>
                </div>
                <div className="col-span-2 text-[#8E8E93] capitalize">
                  {ev.type}
                </div>
                <div className="col-span-4 text-[#8E8E93] truncate">{ev.date}</div>
                <div className="col-span-2 text-right text-[#3B82F6] truncate">
                  {ev.actor}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Scroll-to-Top Floating Button */}
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Scroll to top"
        className="fixed bottom-20 right-4 z-30 w-11 h-11 rounded-full bg-[#3898FF] hover:bg-[#52A7FF] text-white shadow-xl flex items-center justify-center transition-transform active:scale-95"
      >
        <ArrowUp size={20} strokeWidth={2.5} />
      </button>
    </div>
  );
};
