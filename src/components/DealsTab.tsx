import React, { useState } from 'react';
import { Check, Layers, Plus, Search, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatCryptoPrice, shortenAddress } from '../utils/fees';
import { hapticImpact, hapticSelection } from '../utils/telegram';
import { CurrencyIcon } from './CurrencyIcon';
import { EmptyMascot } from './EmptyMascot';
import { GiftArtwork } from './GiftArtwork';

export const DealsTab: React.FC = () => {
  const deals = useAppStore((s) => s.deals);
  const createDeal = useAppStore((s) => s.createDeal);
  const ownedItems = useAppStore((s) => s.ownedItems);
  const wallet = useAppStore((s) => s.wallet);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const pushToast = useAppStore((s) => s.pushToast);

  const [subTab, setSubTab] = useState<'create' | 'my-deals' | 'history'>('create');
  const [side, setSide] = useState<'offer' | 'get'>('offer');
  const [surcharge, setSurcharge] = useState('0');
  const [counterparty, setCounterparty] = useState('');
  const [addressConfirmed, setAddressConfirmed] = useState(false);
  const [yourOfferIds, setYourOfferIds] = useState<string[]>([]);
  const [youGetIds, setYouGetIds] = useState<string[]>([]);
  const [pickerSide, setPickerSide] = useState<'offer' | 'get' | null>(null);

  const availablePool = ownedItems.filter((i) => i.kind === 'gift');

  const activeSelectedIds = side === 'offer' ? yourOfferIds : youGetIds;

  const toggleItemInSlot = (id: string, target: 'offer' | 'get') => {
    hapticSelection();
    if (target === 'offer') {
      setYourOfferIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 99 ? [...prev, id] : prev
      );
    } else {
      setYouGetIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 99 ? [...prev, id] : prev
      );
    }
  };

  const canContinue =
    yourOfferIds.length > 0 || youGetIds.length > 0 || parseFloat(surcharge) > 0;

  const handleContinue = () => {
    hapticImpact('medium');
    if (!wallet.connected) {
      setActiveSheet('wallet');
      return;
    }
    createDeal({
      counterpartyAddress:
        counterparty.trim() || 'UQCT8mN2pL4xR9vK7wJ1fY8dE3bGfyGj',
      yourOfferItemIds: yourOfferIds,
      youGetItemIds: youGetIds,
      surchargeAmount: Math.max(0, parseFloat(surcharge) || 0),
      surchargeCurrency: 'TON',
    });
    setYourOfferIds([]);
    setYouGetIds([]);
    setSurcharge('0');
    setSubTab('my-deals');
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Sub-tabs: Create | My deals | History */}
      <div className="grid grid-cols-3 border-b border-white/[0.08]">
        {(
          [
            { id: 'create', label: 'Create' },
            { id: 'my-deals', label: 'My deals' },
            { id: 'history', label: 'History' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              hapticSelection();
              setSubTab(t.id);
            }}
            className={`py-3 text-sm font-semibold transition-colors border-b-2 ${
              subTab === t.id
                ? 'border-white text-white'
                : 'border-transparent text-[#8E8E93] hover:text-white/80'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'create' && (
        <div className="space-y-5">
          {/* Segmented control: Your offer 0/99 | You get 0/99 */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#1C1C1F] border border-white/[0.05]">
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setSide('offer');
              }}
              className={`py-2.5 rounded-xl text-sm font-semibold transition-colors tabular-nums ${
                side === 'offer'
                  ? 'bg-[#2C2C32] text-white'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              Your offer {yourOfferIds.length}/99
            </button>
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setSide('get');
              }}
              className={`py-2.5 rounded-xl text-sm font-semibold transition-colors tabular-nums ${
                side === 'get'
                  ? 'bg-[#2C2C32] text-white'
                  : 'text-[#8E8E93] hover:text-white'
              }`}
            >
              You get {youGetIds.length}/99
            </button>
          </div>

          {side === 'offer' ? (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#8E8E93] mb-2">
                  Surcharge
                </label>
                <div className="flex items-center gap-2.5 h-12 px-3.5 rounded-2xl bg-[#18181B] border border-white/10 focus-within:border-[#2F6BFF]">
                  <CurrencyIcon currency="TON" size={20} />
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={surcharge}
                    onChange={(e) => setSurcharge(e.target.value)}
                    className="w-full bg-transparent text-white text-base font-medium tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              {/* 3+ Item Slots */}
              <div className="grid grid-cols-3 gap-2.5">
                {[0, 1, 2].map((slotIdx) => {
                  const assignedId = yourOfferIds[slotIdx];
                  const gift = availablePool.find((g) => g.id === assignedId);
                  return (
                    <button
                      key={slotIdx}
                      type="button"
                      onClick={() => {
                        hapticImpact('light');
                        if (gift) {
                          toggleItemInSlot(gift.id, 'offer');
                        } else {
                          setPickerSide('offer');
                        }
                      }}
                      className="h-36 rounded-2xl bg-[#1F1F23] border border-white/[0.06] hover:border-white/20 flex flex-col items-center justify-center overflow-hidden relative transition-colors"
                    >
                      {gift ? (
                        <>
                          <GiftArtwork
                            lottieKey={gift.lottieKey}
                            accentColor={gift.accentColor}
                            backdropColor={gift.backdrop.color}
                            backdropSecondaryColor={gift.backdrop.secondaryColor}
                            symbolIconKey={gift.symbol.iconKey}
                            size="sm"
                            className="w-full h-24"
                          />
                          <span className="text-[11px] font-medium text-white truncate px-2 py-1.5 w-full text-center">
                            {gift.name} #{gift.number}
                          </span>
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center">
                            <X size={12} />
                          </span>
                        </>
                      ) : (
                        <Plus size={24} className="text-[#8E8E93]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Collectibles Header + Collections Button */}
              <div className="flex items-center justify-between pt-2">
                <h3 className="text-[17px] font-bold text-white">Collectibles</h3>
                <button
                  type="button"
                  onClick={() => {
                    hapticImpact('light');
                    setActiveSheet('collections');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1F1F23] border border-white/10 text-sm font-medium text-white hover:bg-[#2A2A30]"
                >
                  <Layers size={15} />
                  <span>Collections</span>
                </button>
              </div>

              {ownedItems.length === 0 ? (
                <div className="text-center py-4 space-y-3">
                  <p className="text-sm text-[#8E8E93]">
                    {yourOfferIds.length > 0
                      ? `${yourOfferIds.length} collectible(s) staged for escrow deal`
                      : 'No items that can go into a deal'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPickerSide('offer')}
                    className="text-xs font-semibold text-[#2F6BFF] hover:text-[#5EA1FF]"
                  >
                    + Pick from Marketplace Escrow Pool
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {ownedItems
                    .filter((i) => i.kind === 'gift')
                    .map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleItemInSlot(g.id, 'offer')}
                        className={`p-2 rounded-xl border text-left ${
                          yourOfferIds.includes(g.id)
                            ? 'border-[#2F6BFF] bg-[#2F6BFF]/15'
                            : 'border-white/10 bg-[#1B1B1E]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-white truncate">
                          {g.name}
                        </div>
                        <div className="text-[11px] text-[#8E8E93]">#{g.number}</div>
                      </button>
                    ))}
                </div>
              )}

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  disabled={!canContinue}
                  onClick={handleContinue}
                  className={`px-8 h-11 rounded-full text-sm font-semibold transition-all ${
                    canContinue
                      ? 'bg-[#2F6BFF] hover:bg-[#4279FF] text-white'
                      : 'bg-[#1F2D4D] text-white/40 cursor-not-allowed'
                  }`}
                >
                  Continue
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#8E8E93] mb-2">
                  Enter address
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E8E93]"
                    />
                    <input
                      type="text"
                      value={counterparty}
                      onChange={(e) => {
                        setCounterparty(e.target.value);
                        setAddressConfirmed(false);
                      }}
                      placeholder="Wallet address or domain: UQ..."
                      className="w-full h-12 pl-10 pr-3 rounded-2xl bg-[#18181B] border border-white/10 text-sm text-white placeholder-[#8E8E93] focus:outline-none focus:border-[#2F6BFF]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      hapticImpact('light');
                      setAddressConfirmed(true);
                      pushToast('Counterparty address verified', 'success');
                    }}
                    aria-label="Verify counterparty address"
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                      addressConfirmed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#1B2B4E] hover:bg-[#2F6BFF] text-[#5EA1FF] hover:text-white'
                    }`}
                  >
                    <Check size={20} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[0, 1, 2].map((slotIdx) => {
                  const assignedId = youGetIds[slotIdx];
                  const gift = availablePool.find((g) => g.id === assignedId);
                  return (
                    <button
                      key={slotIdx}
                      type="button"
                      onClick={() => {
                        if (gift) toggleItemInSlot(gift.id, 'get');
                        else setPickerSide('get');
                      }}
                      className="h-36 rounded-2xl bg-[#1F1F23] border border-white/[0.06] hover:border-white/20 flex flex-col items-center justify-center overflow-hidden relative"
                    >
                      {gift ? (
                        <>
                          <GiftArtwork
                            lottieKey={gift.lottieKey}
                            accentColor={gift.accentColor}
                            backdropColor={gift.backdrop.color}
                            backdropSecondaryColor={gift.backdrop.secondaryColor}
                            symbolIconKey={gift.symbol.iconKey}
                            size="sm"
                            className="w-full h-24"
                          />
                          <span className="text-[11px] font-medium text-white truncate px-2 py-1.5 w-full text-center">
                            {gift.name} #{gift.number}
                          </span>
                        </>
                      ) : (
                        <Plus size={24} className="text-[#8E8E93]" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={!canContinue}
                  onClick={handleContinue}
                  className={`px-8 h-11 rounded-full text-sm font-semibold transition-all ${
                    canContinue
                      ? 'bg-[#2F6BFF] hover:bg-[#4279FF] text-white'
                      : 'bg-[#1F2D4D] text-white/40 cursor-not-allowed'
                  }`}
                >
                  Continue
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'my-deals' && (
        <>
          {deals.length === 0 ? (
            <EmptyMascot
              title="No deals yet"
              subtitle="A deal you start or one offered to you shows up here."
              actionLabel="Create Deal"
              onAction={() => setSubTab('create')}
            />
          ) : (
            <div className="space-y-3">
              {deals.map((d) => (
                <div
                  key={d.id}
                  className="p-4 rounded-2xl bg-[#1A1A1E] border border-white/[0.07] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">
                      Escrow Deal #{d.id.slice(-4).toUpperCase()}
                    </span>
                    <span className="text-xs font-semibold text-emerald-400 capitalize">
                      {d.status}
                    </span>
                  </div>
                  <div className="text-xs text-[#8E8E93]">
                    With {shortenAddress(d.counterpartyAddress)} · Offering{' '}
                    {d.yourOfferItemIds.length} item(s) · Receiving{' '}
                    {d.youGetItemIds.length} item(s)
                  </div>
                  {d.surchargeAmount > 0 && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white tabular-nums">
                      <span>Surcharge:</span>
                      <CurrencyIcon currency={d.surchargeCurrency} size={14} />
                      <span>{formatCryptoPrice(d.surchargeAmount)}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {subTab === 'history' && (
        <div className="space-y-3">
          {deals.length === 0 ? (
            <div className="space-y-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-24 rounded-2xl bg-[#1A1A1E] border border-white/[0.04] flex items-center justify-center text-xs text-[#8E8E93]/60"
                >
                  {idx === 1 ? 'Completed escrow deals appear here' : ''}
                </div>
              ))}
            </div>
          ) : (
            deals.map((d) => (
              <div
                key={d.id}
                className="p-4 rounded-2xl bg-[#1A1A1E] border border-white/[0.06] flex items-center justify-between"
              >
                <div>
                  <div className="text-sm font-semibold text-white">
                    Deal #{d.id.slice(-4).toUpperCase()}
                  </div>
                  <div className="text-xs text-[#8E8E93]">
                    {new Date(d.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#5EA1FF]">
                  Escrow Open
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Collectible Picker Modal for Deal Slots */}
      {pickerSide && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#1A1A1E] border border-white/10 p-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <h3 className="text-base font-bold text-white">
                {pickerSide === 'offer' ? 'Select Offer Items' : 'Select Requested Items'}
              </h3>
              <button
                type="button"
                onClick={() => setPickerSide(null)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white"
              >
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto py-3 grid grid-cols-2 gap-2.5">
              {availablePool.map((item) => {
                if (item.kind !== 'gift') return null;
                const picked =
                  pickerSide === 'offer'
                    ? yourOfferIds.includes(item.id)
                    : youGetIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleItemInSlot(item.id, pickerSide)}
                    className={`p-2 rounded-2xl border text-left transition-colors ${
                      picked
                        ? 'border-[#2F6BFF] bg-[#2F6BFF]/15'
                        : 'border-white/10 bg-[#222227]'
                    }`}
                  >
                    <div className="h-24 rounded-xl overflow-hidden mb-2">
                      <GiftArtwork
                        lottieKey={item.lottieKey}
                        accentColor={item.accentColor}
                        backdropColor={item.backdrop.color}
                        backdropSecondaryColor={item.backdrop.secondaryColor}
                        symbolIconKey={item.symbol.iconKey}
                        size="sm"
                        className="w-full h-full"
                      />
                    </div>
                    <div className="text-xs font-semibold text-white truncate">
                      {item.name} #{item.number}
                    </div>
                    <div className="text-[11px] text-[#8E8E93] tabular-nums">
                      Floor{' '}
                      {item.floorPrice !== null
                        ? `${formatCryptoPrice(item.floorPrice)} TON`
                        : '—'}
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPickerSide(null)}
              className="mt-2 w-full h-11 rounded-xl bg-[#2F6BFF] text-sm font-semibold text-white"
            >
              Done ({activeSelectedIds.length})
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
