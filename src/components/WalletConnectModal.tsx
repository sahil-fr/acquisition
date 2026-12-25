import React, { useEffect, useState } from 'react';
import {
  useTonConnectModal,
  useTonConnectUI,
  useTonWallet,
} from '@tonconnect/ui-react';
import {
  Check,
  Copy,
  ExternalLink,
  LogOut,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatCryptoPrice, shortenAddress, toUsd } from '../utils/fees';
import { hapticImpact } from '../utils/telegram';
import { CurrencyIcon } from './CurrencyIcon';

/**
 * Directly opens the official @tonconnect/ui-react modal when wallet is disconnected,
 * and shows the connected TON wallet management sheet when connected.
 */
export const WalletConnectModal: React.FC = () => {
  const activeSheet = useAppStore((s) => s.activeSheet);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const wallet = useAppStore((s) => s.wallet);
  const syncTonConnectWallet = useAppStore((s) => s.syncTonConnectWallet);
  const disconnectWallet = useAppStore((s) => s.disconnectWallet);
  const pushToast = useAppStore((s) => s.pushToast);

  const [tonConnectUI] = useTonConnectUI();
  const tonWallet = useTonWallet();
  const { open: openTonConnectModal } = useTonConnectModal();
  const [copied, setCopied] = useState(false);

  // Sync official TON Connect session into Zustand store
  useEffect(() => {
    if (tonWallet?.account?.address) {
      const name =
        'name' in tonWallet && typeof tonWallet.name === 'string'
          ? tonWallet.name
          : 'TON Wallet';
      syncTonConnectWallet(true, tonWallet.account.address, name);
    } else {
      syncTonConnectWallet(false, '', '');
    }
  }, [tonWallet, syncTonConnectWallet]);

  // If disconnected and wallet sheet is requested, open official TON Connect modal directly
  useEffect(() => {
    if (activeSheet === 'wallet' && !wallet.connected && !tonWallet) {
      setActiveSheet('none');
      try {
        openTonConnectModal();
      } catch {
        tonConnectUI.openModal();
      }
    }
  }, [activeSheet, wallet.connected, tonWallet, openTonConnectModal, tonConnectUI, setActiveSheet]);

  if (activeSheet !== 'wallet' || !wallet.connected) return null;

  const handleDisconnect = async () => {
    hapticImpact('medium');
    try {
      await tonConnectUI.disconnect();
    } catch {
      // ignore
    }
    disconnectWallet();
  };

  const handleCopyAddress = () => {
    if (!wallet.address) return;
    hapticImpact('light');
    navigator.clipboard?.writeText(wallet.address);
    setCopied(true);
    pushToast('Wallet address copied', 'success');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSwitchWallet = () => {
    hapticImpact('light');
    setActiveSheet('none');
    try {
      openTonConnectModal();
    } catch {
      tonConnectUI.openModal();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#18191E] border border-white/10 p-5 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2F6BFF]/20 text-[#5EA1FF] flex items-center justify-center">
              <Wallet size={19} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Connected Wallet</h2>
              <p className="text-xs text-[#8E8E93]">{wallet.walletName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveSheet('none')}
            aria-label="Close Wallet Modal"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl bg-[#22232A] border border-white/[0.07] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#8E8E93]">TON Address</span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                <ShieldCheck size={14} />
                Connected
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-bold text-white font-mono tabular-nums">
                {shortenAddress(wallet.address, 8, 6)}
              </span>
              <button
                type="button"
                onClick={handleCopyAddress}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-[#22232A] border border-white/[0.06] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[#8E8E93]">
                <CurrencyIcon currency="TON" size={14} />
                TON Balance
              </div>
              <div className="mt-1 text-lg font-bold text-white tabular-nums">
                {wallet.balanceTon !== null ? formatCryptoPrice(wallet.balanceTon) : '—'}
              </div>
              <div className="text-xs text-[#8E8E93] tabular-nums">
                {wallet.balanceTon !== null ? `≈ $${toUsd(wallet.balanceTon, 'TON')}` : '—'}
              </div>
            </div>

            <div className="rounded-2xl bg-[#22232A] border border-white/[0.06] p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[#8E8E93]">
                <CurrencyIcon currency="USDT" size={14} />
                USDT Balance
              </div>
              <div className="mt-1 text-lg font-bold text-white tabular-nums">
                {wallet.balanceUsdt !== null ? formatCryptoPrice(wallet.balanceUsdt) : '—'}
              </div>
              <div className="text-xs text-[#8E8E93] tabular-nums">
                {wallet.balanceUsdt !== null ? `≈ $${formatCryptoPrice(wallet.balanceUsdt)}` : '—'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSwitchWallet}
            className="w-full h-11 rounded-2xl bg-[#24262E] hover:bg-[#2E313B] border border-white/10 text-sm font-semibold text-white flex items-center justify-center gap-2"
          >
            <ExternalLink size={15} />
            Switch Wallet via TON Connect
          </button>

          <button
            type="button"
            onClick={() => void handleDisconnect()}
            className="w-full h-11 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-sm font-semibold text-rose-400 flex items-center justify-center gap-2"
          >
            <LogOut size={15} />
            Disconnect Wallet
          </button>
        </div>
      </div>
    </div>
  );
};
