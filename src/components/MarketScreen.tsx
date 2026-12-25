import React from 'react';
import { useAppStore } from '../store/useAppStore';
import { MarketSubTab } from '../types/marketplace';
import { hapticSelection } from '../utils/telegram';
import { GiftsTab } from './GiftsTab';
import { NumbersTab } from './NumbersTab';
import { UsernamesTab } from './UsernamesTab';
import { DealsTab } from './DealsTab';
import { BundlesTab } from './BundlesTab';
import { StickersTab } from './StickersTab';

const TOP_TABS: Array<{ id: MarketSubTab; label: string }> = [
  { id: 'gifts', label: 'Gifts' },
  { id: 'numbers', label: 'Numbers' },
  { id: 'usernames', label: 'Usernames' },
  { id: 'deals', label: 'Deals' },
  { id: 'bundles', label: 'Bundles' },
  { id: 'stickers', label: 'Stickers' },
];

export const MarketScreen: React.FC = () => {
  const marketSubTab = useAppStore((s) => s.marketSubTab);
  const setMarketSubTab = useAppStore((s) => s.setMarketSubTab);

  return (
    <div className="space-y-3.5">
      {/* Horizontal Top Tabs */}
      <div className="flex items-center gap-5 overflow-x-auto no-scrollbar border-b border-white/[0.07] -mx-3 sm:-mx-5 px-3 sm:px-5">
        {TOP_TABS.map((tab) => {
          const active = marketSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                hapticSelection();
                setMarketSubTab(tab.id);
              }}
              className={`relative py-3 text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active ? 'text-white' : 'text-[#8E8E93] hover:text-white/80'
              }`}
            >
              {tab.label}
              {active && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-white" />
              )}
            </button>
          );
        })}
      </div>

      {marketSubTab === 'gifts' && <GiftsTab />}
      {marketSubTab === 'numbers' && <NumbersTab />}
      {marketSubTab === 'usernames' && <UsernamesTab />}
      {marketSubTab === 'deals' && <DealsTab />}
      {marketSubTab === 'bundles' && <BundlesTab />}
      {marketSubTab === 'stickers' && <StickersTab />}
    </div>
  );
};
