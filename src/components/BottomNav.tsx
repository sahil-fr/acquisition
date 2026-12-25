import React from 'react';
import {
  ShoppingBag,
  Compass,
  ShoppingCart,
  UserCircle2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { BottomNavTab } from '../types/marketplace';
import { hapticSelection } from '../utils/telegram';
import { TelegramStarIcon } from './TelegramStarIcon';

const StarsNavIcon: React.FC<{ size?: number; strokeWidth?: number }> = ({ size = 21 }) => (
  <TelegramStarIcon size={size} />
);

const NAV_ITEMS: Array<{
  id: BottomNavTab;
  label: string;
  Icon: React.FC<{ size?: number; strokeWidth?: number }>;
}> = [
  { id: 'market', label: 'Market', Icon: ShoppingBag },
  { id: 'stars', label: 'Stars', Icon: StarsNavIcon },
  { id: 'explorer', label: 'Explorer', Icon: Compass },
  { id: 'cart', label: 'Cart', Icon: ShoppingCart },
  { id: 'my-items', label: 'My Items', Icon: UserCircle2 },
];

export const BottomNav: React.FC = () => {
  const bottomTab = useAppStore((s) => s.bottomTab);
  const setBottomTab = useAppStore((s) => s.setBottomTab);
  const cartCount = useAppStore((s) => s.cart.length);

  return (
    <nav
      aria-label="Primary Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#141416]/95 backdrop-blur-md border-t border-white/[0.07] pb-safe"
    >
      <div className="max-w-6xl mx-auto grid grid-cols-5 h-[60px] items-center">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = bottomTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                hapticSelection();
                setBottomTab(id);
              }}
              className={`relative flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
                active ? 'text-[#2F6BFF]' : 'text-[#8E8E93] hover:text-white/80'
              }`}
            >
              <div className="relative">
                <Icon size={21} strokeWidth={active ? 2.2 : 1.8} />
                {id === 'cart' && cartCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#2F6BFF] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {cartCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium tracking-tight mt-1 whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
