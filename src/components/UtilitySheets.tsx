import React from 'react';
import { ExternalLink, Shield, Sparkles, X, Zap } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const UtilitySheets: React.FC = () => {
  const activeSheet = useAppStore((s) => s.activeSheet);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const wallet = useAppStore((s) => s.wallet);
  const pushToast = useAppStore((s) => s.pushToast);

  if (
    activeSheet !== 'add-gift' &&
    activeSheet !== 'instant-sell' &&
    activeSheet !== 'menu'
  ) {
    return null;
  }

  if (activeSheet === 'add-gift') {
    return (
      <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center">
        <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#1A1A1E] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-white">List a Gift</h2>
            <button
              type="button"
              onClick={() => setActiveSheet('none')}
              className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white"
            >
              <X size={18} />
            </button>
          </div>
          <p className="text-sm text-[#8E8E93] leading-relaxed">
            Direct listing and rent-out transactions use Marketapp on-chain API routes
            and TON Connect wallet signing (scheduled in Phase 3/4).
          </p>
          <button
            type="button"
            onClick={() => setActiveSheet(wallet.connected ? 'none' : 'wallet')}
            className="w-full h-12 rounded-2xl bg-[#2F6BFF] hover:bg-[#4279FF] text-sm font-semibold text-white"
          >
            {wallet.connected ? 'Close' : 'Connect TON Wallet'}
          </button>
        </div>
      </div>
    );
  }

  if (activeSheet === 'instant-sell') {
    return (
      <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center">
        <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#1A1A1E] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap size={18} className="fill-amber-400 text-amber-400" />
              <h2 className="text-lg font-bold text-white">Instant Sell</h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveSheet('none')}
              className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white"
            >
              <X size={18} />
            </button>
          </div>

          <p className="text-sm text-[#8E8E93] leading-relaxed">
            Instant sell pool quotes are not exposed by the Marketapp public API.
          </p>

          <button
            type="button"
            onClick={() => setActiveSheet('none')}
            className="w-full h-12 rounded-2xl bg-[#2F6BFF] hover:bg-[#4279FF] text-sm font-semibold text-white"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  // Menu Sheet
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#1A1A1E] border border-white/10 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/logo.png"
              alt="Acquisition"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover"
            />
            <span className="text-lg font-bold text-white">Acquisition</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveSheet('none')}
            className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="rounded-2xl bg-[#22232A] border border-white/[0.06] divide-y divide-white/[0.06]">
          <button
            type="button"
            onClick={() => setActiveSheet('wallet')}
            className="w-full p-3.5 flex items-center justify-between text-sm text-white hover:bg-white/[0.03]"
          >
            <span className="flex items-center gap-2.5">
              <Shield size={16} className="text-[#2F6BFF]" />
              TON Connect Wallet
            </span>
            <ExternalLink size={15} className="text-[#8E8E93]" />
          </button>
          <button
            type="button"
            onClick={() => {
              pushToast('2% Acquisition Fee splits transparently on-chain at checkout', 'info');
              setActiveSheet('none');
            }}
            className="w-full p-3.5 flex items-center justify-between text-sm text-white hover:bg-white/[0.03]"
          >
            <span className="flex items-center gap-2.5">
              <Sparkles size={16} className="text-amber-400" />
              Fee Schedule (2% Transparent Split)
            </span>
            <span className="text-xs font-semibold text-[#5EA1FF]">2%</span>
          </button>
        </div>
      </div>
    </div>
  );
};
