import React from 'react';
import {
  ChevronDown,
  MoreVertical,
  Wallet,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { shortenAddress } from '../utils/fees';
import { hapticImpact } from '../utils/telegram';

export const AppHeader: React.FC = () => {
  const closeItemDetail = useAppStore((s) => s.closeItemDetail);
  const setBottomTab = useAppStore((s) => s.setBottomTab);
  const wallet = useAppStore((s) => s.wallet);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);

  return (
    <header className="sticky top-0 z-40 bg-[#121212]/95 backdrop-blur-md border-b border-white/[0.06] pt-safe">
      <div className="max-w-6xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
        {/* Left: Logo to the LEFT of "Acquisition" (no Back button on home page) */}
        <button
          type="button"
          onClick={() => {
            hapticImpact('light');
            closeItemDetail();
            setBottomTab('market');
          }}
          className="flex items-center gap-2 shrink-0 focus:outline-none"
        >
          <img
            src="/assets/logo.png"
            alt="Acquisition logo"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover ring-1 ring-white/15"
          />
          <span className="text-[18px] font-bold tracking-tight text-white whitespace-nowrap">
            Acquisition
          </span>
        </button>

        {/* Right: Wallet Connect + Dropdown + Menu */}
        <div className="flex items-center gap-1.5 justify-end min-w-[76px]">
          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              setActiveSheet('wallet');
            }}
            aria-label={wallet.connected ? 'Wallet menu' : 'Connect Wallet'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[34px] whitespace-nowrap shrink-0 ${
              wallet.connected
                ? 'bg-[#1F1F23] text-white border border-white/10 hover:bg-[#2A2A30]'
                : 'bg-[#2F6BFF] text-white hover:bg-[#4279FF]'
            }`}
          >
            <Wallet size={13} />
            {wallet.connected ? (
              <span className="tabular-nums">{shortenAddress(wallet.address, 4, 4)}</span>
            ) : (
              <span>Connect</span>
            )}
          </button>

          <div className="hidden sm:flex items-center bg-[#1F1F23] rounded-full p-0.5 border border-white/[0.06]">
            <button
              type="button"
              onClick={() => {
                hapticImpact('light');
                setActiveSheet('collections');
              }}
              aria-label="Quick collections switcher"
              className="w-8 h-8 flex items-center justify-center rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            >
              <ChevronDown size={16} />
            </button>
            <button
              type="button"
              onClick={() => {
                hapticImpact('light');
                setActiveSheet('menu');
              }}
              aria-label="Open menu"
              className="w-8 h-8 flex items-center justify-center rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            >
              <MoreVertical size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticImpact('light');
              setActiveSheet('menu');
            }}
            aria-label="Open menu"
            className="sm:hidden w-9 h-9 flex items-center justify-center rounded-full bg-[#1F1F23] text-white/85 hover:text-white"
          >
            <MoreVertical size={16} />
          </button>
        </div>
      </div>
    </header>
  );
};
