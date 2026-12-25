import React, { useState } from 'react';
import { useTonConnectUI, useTonWallet } from '@tonconnect/ui-react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  calculateCheckoutBreakdown,
  formatCryptoPrice,
  toUsd,
} from '../utils/fees';
import { hapticImpact, hapticNotification } from '../utils/telegram';
import { CurrencyIcon } from './CurrencyIcon';

export const CheckoutModal: React.FC = () => {
  const activeSheet = useAppStore((s) => s.activeSheet);
  const checkoutIntent = useAppStore((s) => s.checkoutIntent);
  const clearCheckoutIntent = useAppStore((s) => s.clearCheckoutIntent);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const completeCheckoutPurchase = useAppStore((s) => s.completeCheckoutPurchase);
  const wallet = useAppStore((s) => s.wallet);

  const [tonConnectUI] = useTonConnectUI();
  const tonWallet = useTonWallet();
  const [submitting, setSubmitting] = useState(false);

  if (activeSheet !== 'checkout' || !checkoutIntent) return null;

  const primaryCurrency = checkoutIntent.items[0]?.item.currency ?? 'TON';
  const baseSubtotal = checkoutIntent.items.reduce((sum, entry) => {
    const unit =
      entry.customPrice ??
      (entry.mode === 'rent'
        ? (entry.item.rentPricePerDay ?? entry.item.price * 0.015) *
          (entry.rentDays ?? 2)
        : entry.item.price);
    return sum + unit;
  }, 0);

  const breakdown = calculateCheckoutBreakdown(baseSubtotal, primaryCurrency);

  const handleConfirm = async () => {
    hapticImpact('heavy');
    setSubmitting(true);
    try {
      if (tonWallet?.account?.address) {
        // Real TON Connect transaction with dual output (seller + FEE_WALLET 2% split)
        // In Phase 2, payload & exact split amounts are returned by backend /api/tx/build
        const nanoTotal = Math.round(breakdown.basePrice * 1e9).toString();
        const nanoFee = Math.round(breakdown.platformFee * 1e9).toString();
        await tonConnectUI.sendTransaction({
          validUntil: Math.floor(Date.now() / 1000) + 300,
          messages: [
            {
              address: checkoutIntent.items[0].item.ownerAddress,
              amount: nanoTotal,
            },
            {
              address: 'UQCT8mN2pL4xR9vK7wJ1fY8dE3bGfyGj',
              amount: nanoFee,
            },
          ],
        });
      } else {
        // Phase 1 simulated on-chain settlement delay
        await new Promise((r) => setTimeout(r, 650));
      }
      hapticNotification('success');
      completeCheckoutPurchase(checkoutIntent);
    } catch {
      hapticNotification('error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#18191E] border border-white/10 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">Confirm Transaction</h2>
            <p className="text-xs text-[#8E8E93] mt-0.5">
              Wallet: {wallet.walletName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              clearCheckoutIntent();
              setActiveSheet('none');
            }}
            aria-label="Close Checkout"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Item(s) Summary */}
        <div className="rounded-2xl bg-[#22232A] border border-white/[0.06] p-3.5 space-y-2 max-h-40 overflow-y-auto">
          {checkoutIntent.items.map(({ item, mode, rentDays, customPrice }, idx) => {
            const title =
              item.kind === 'gift'
                ? `${item.name} #${item.number}`
                : item.kind === 'number'
                  ? item.phoneNumber
                  : item.handle;
            const amount =
              customPrice ??
              (mode === 'rent'
                ? (item.rentPricePerDay ?? item.price * 0.015) * (rentDays ?? 2)
                : item.price);
            return (
              <div key={`${item.id}-${idx}`} className="flex items-center justify-between text-sm">
                <div className="min-w-0 pr-2">
                  <div className="font-semibold text-white truncate">{title}</div>
                  <div className="text-xs text-[#8E8E93]">
                    {mode === 'rent'
                      ? `Rent for ${rentDays ?? 2} days`
                      : mode === 'bid'
                        ? 'Auction Bid'
                        : 'Instant Buy'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 font-bold text-white tabular-nums shrink-0">
                  <CurrencyIcon currency={item.currency} size={15} />
                  <span>{formatCryptoPrice(amount)}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Transparent Fee Breakdown */}
        <div className="rounded-2xl bg-[#1E212B] border border-white/[0.07] p-4 space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-[#8E8E93]">Order Subtotal</span>
            <span className="font-semibold text-white tabular-nums">
              {formatCryptoPrice(breakdown.basePrice)} {breakdown.currency}
            </span>
          </div>

          <div className="flex justify-between">
            <span className="text-[#8E8E93]">Acquisition Fee (2%)</span>
            <span className="font-semibold text-[#5EA1FF] tabular-nums">
              +{formatCryptoPrice(breakdown.platformFee)} {breakdown.currency}
            </span>
          </div>

          <div className="flex justify-between">
            <span className="text-[#8E8E93]">TON Network Gas</span>
            <span className="font-semibold text-white tabular-nums">
              +{breakdown.networkFee} TON
            </span>
          </div>

          <div className="pt-2.5 border-t border-white/[0.08] flex items-center justify-between">
            <span className="text-base font-bold text-white">Total Payable</span>
            <div className="text-right tabular-nums">
              <div className="flex items-center justify-end gap-1.5 text-base font-bold text-white">
                <CurrencyIcon currency={breakdown.currency} size={17} />
                <span>
                  {formatCryptoPrice(breakdown.totalPayable)} {breakdown.currency}
                </span>
              </div>
              <div className="text-xs text-[#8E8E93]">
                ≈ ${toUsd(breakdown.totalPayable, breakdown.currency)} (
                ~{breakdown.networkFeeRefundEstimate} TON gas refunded)
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2 text-xs text-[#8E8E93] px-1">
          <ShieldCheck size={15} className="text-emerald-400 shrink-0 mt-0.5" />
          <span>
            The 2% Acquisition fee is split atomically inside the same TON
            transaction to the verified protocol fee wallet.
          </span>
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleConfirm()}
          className="w-full h-12 rounded-2xl bg-[#2F6BFF] hover:bg-[#4279FF] disabled:opacity-60 text-white font-semibold text-[15px] flex items-center justify-center gap-2 shadow-lg shadow-[#2F6BFF]/25 transition-all"
        >
          <Lock size={16} />
          <span>
            {submitting
              ? 'Signing on TON...'
              : `Pay ${formatCryptoPrice(breakdown.totalPayable)} ${breakdown.currency}`}
          </span>
        </button>
      </div>
    </div>
  );
};
