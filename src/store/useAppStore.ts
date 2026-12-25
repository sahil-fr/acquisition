import { create } from 'zustand';
import {
  BottomNavTab,
  CartItem,
  CurrencyCode,
  DealRecord,
  FilterState,
  GiftItem,
  MarketplaceItem,
  MarketSubTab,
  OfferRecord,
  SortOption,
} from '../types/marketplace';
import type { TelegramProfile } from '../utils/telegram';

export type ActiveSheet =
  | 'none'
  | 'filters'
  | 'collections'
  | 'backdrop'
  | 'symbol'
  | 'model'
  | 'wallet'
  | 'make-offer'
  | 'checkout'
  | 'add-gift'
  | 'instant-sell'
  | 'menu'
  | 'rent-info';

export interface CheckoutIntent {
  items: Array<{
    item: MarketplaceItem;
    mode: 'buy' | 'rent' | 'bid';
    rentDays?: number;
    customPrice?: number;
  }>;
  source: 'detail' | 'cart' | 'quick';
}

export interface WalletSession {
  connected: boolean;
  address: string;
  walletName: string;
  balanceTon: number | null;
  balanceUsdt: number | null;
  gemsPoints: number;
}

export interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'info' | 'error';
}

const DEFAULT_FILTERS: FilterState = {
  saleTypes: [],
  giftTypes: [],
  marketplaces: [],
  coins: [],
  ownership: [],
  priceMin: '',
  priceMax: '',
  collections: [],
  backdrops: [],
  symbols: [],
  models: [],
};

interface AppState {
  // Splash
  splashVisible: boolean;
  setSplashVisible: (visible: boolean) => void;

  // Telegram profile
  telegramUser: TelegramProfile | null;
  setTelegramUser: (user: TelegramProfile | null) => void;

  // Navigation
  bottomTab: BottomNavTab;
  setBottomTab: (tab: BottomNavTab) => void;
  marketSubTab: MarketSubTab;
  setMarketSubTab: (tab: MarketSubTab) => void;
  selectedItemId: string | null;
  selectedItemSnapshot: MarketplaceItem | null;
  openItemDetail: (item: MarketplaceItem) => void;
  closeItemDetail: () => void;

  // Query state
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  sortBy: SortOption;
  setSortBy: (sort: SortOption) => void;
  viewMode: 'grid' | 'list';
  toggleViewMode: () => void;
  selectMode: boolean;
  toggleSelectMode: () => void;
  selectedIds: string[];
  toggleSelectedId: (id: string) => void;
  clearSelectedIds: () => void;

  // Numbers & Usernames sub-mode
  numbersMode: 'for_sale' | 'for_rent';
  setNumbersMode: (mode: 'for_sale' | 'for_rent') => void;
  usernamesMode: 'for_sale' | 'for_auction' | 'for_rent';
  setUsernamesMode: (mode: 'for_sale' | 'for_auction' | 'for_rent') => void;

  // Filters
  filters: FilterState;
  setFilters: (patch: Partial<FilterState>) => void;
  resetFilters: () => void;

  // Sheets & Modals
  activeSheet: ActiveSheet;
  setActiveSheet: (sheet: ActiveSheet) => void;
  offerTargetItem: MarketplaceItem | null;
  openMakeOffer: (item: MarketplaceItem) => void;
  checkoutIntent: CheckoutIntent | null;
  pendingIntentAfterConnect: CheckoutIntent | null;
  openCheckoutOrConnect: (intent: CheckoutIntent) => void;
  clearCheckoutIntent: () => void;

  // Wallet (real TON Connect only; zero simulated wallet/balance)
  wallet: WalletSession;
  syncTonConnectWallet: (
    connected: boolean,
    address: string,
    walletName: string,
    balanceTon?: number | null
  ) => void;
  disconnectWallet: () => void;

  // User data (Cart, Favorites, Owned/Rented, Deals, Offers)
  favorites: string[];
  toggleFavorite: (id: string) => void;
  cart: CartItem[];
  addToCart: (item: MarketplaceItem, mode?: 'buy' | 'rent', rentDays?: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;

  ownedItems: MarketplaceItem[];
  rentedItems: Array<{ item: MarketplaceItem; days: number; expiresAt: number }>;
  userListedGifts: GiftItem[];
  completeCheckoutPurchase: (intent: CheckoutIntent) => void;

  deals: DealRecord[];
  createDeal: (deal: Omit<DealRecord, 'id' | 'createdAt' | 'status'>) => void;
  offers: OfferRecord[];
  submitOffer: (offer: Omit<OfferRecord, 'id' | 'createdAt' | 'status'>) => void;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;

  // Currency preference
  preferredCoin: CurrencyCode;
  setPreferredCoin: (coin: CurrencyCode) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useAppStore = create<AppState>((set, get) => ({
  splashVisible: true,
  setSplashVisible: (visible) => set({ splashVisible: visible }),

  telegramUser: null,
  setTelegramUser: (telegramUser) => set({ telegramUser }),

  bottomTab: 'market',
  setBottomTab: (tab) =>
    set({ bottomTab: tab, selectedItemId: null, selectedItemSnapshot: null }),

  marketSubTab: 'gifts',
  setMarketSubTab: (tab) => set({ marketSubTab: tab }),

  selectedItemId: null,
  selectedItemSnapshot: null,
  openItemDetail: (item) =>
    set({ selectedItemId: item.id, selectedItemSnapshot: item }),
  closeItemDetail: () =>
    set({ selectedItemId: null, selectedItemSnapshot: null }),

  searchQuery: '',
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  sortBy: 'recent',
  setSortBy: (sortBy) => set({ sortBy }),
  viewMode: 'grid',
  toggleViewMode: () =>
    set((s) => ({ viewMode: s.viewMode === 'grid' ? 'list' : 'grid' })),
  selectMode: false,
  toggleSelectMode: () =>
    set((s) => ({ selectMode: !s.selectMode, selectedIds: [] })),
  selectedIds: [],
  toggleSelectedId: (id) =>
    set((s) => ({
      selectedIds: s.selectedIds.includes(id)
        ? s.selectedIds.filter((x) => x !== id)
        : [...s.selectedIds, id],
    })),
  clearSelectedIds: () => set({ selectedIds: [] }),

  numbersMode: 'for_rent',
  setNumbersMode: (numbersMode) => set({ numbersMode }),
  usernamesMode: 'for_rent',
  setUsernamesMode: (usernamesMode) => set({ usernamesMode }),

  filters: DEFAULT_FILTERS,
  setFilters: (patch) =>
    set((s) => ({ filters: { ...s.filters, ...patch } })),
  resetFilters: () => set({ filters: DEFAULT_FILTERS }),

  activeSheet: 'none',
  setActiveSheet: (activeSheet) => set({ activeSheet }),

  offerTargetItem: null,
  openMakeOffer: (item) => {
    const { wallet } = get();
    if (!wallet.connected) {
      set({ offerTargetItem: item, activeSheet: 'wallet' });
      return;
    }
    set({ offerTargetItem: item, activeSheet: 'make-offer' });
  },

  checkoutIntent: null,
  pendingIntentAfterConnect: null,
  openCheckoutOrConnect: (intent) => {
    const { wallet } = get();
    if (!wallet.connected) {
      set({ pendingIntentAfterConnect: intent, activeSheet: 'wallet' });
      return;
    }
    set({ checkoutIntent: intent, activeSheet: 'checkout' });
  },
  clearCheckoutIntent: () =>
    set({ checkoutIntent: null, pendingIntentAfterConnect: null }),

  wallet: {
    connected: false,
    address: '',
    walletName: '',
    balanceTon: null,
    balanceUsdt: null,
    gemsPoints: 0,
  },

  syncTonConnectWallet: (connected, address, walletName, balanceTon = null) => {
    if (!connected) {
      set((s) => ({
        wallet: {
          ...s.wallet,
          connected: false,
          address: '',
          walletName: '',
          balanceTon: null,
          balanceUsdt: null,
        },
      }));
      return;
    }
    const { pendingIntentAfterConnect, offerTargetItem } = get();
    set((s) => ({
      wallet: {
        ...s.wallet,
        connected: true,
        address,
        walletName,
        balanceTon: balanceTon ?? s.wallet.balanceTon,
      },
      activeSheet: pendingIntentAfterConnect
        ? 'checkout'
        : offerTargetItem
          ? 'make-offer'
          : s.activeSheet === 'wallet'
            ? 'none'
            : s.activeSheet,
      checkoutIntent: pendingIntentAfterConnect ?? s.checkoutIntent,
      pendingIntentAfterConnect: null,
    }));
  },

  disconnectWallet: () => {
    set((s) => ({
      wallet: {
        ...s.wallet,
        connected: false,
        address: '',
        walletName: '',
        balanceTon: null,
        balanceUsdt: null,
      },
      activeSheet: 'none',
    }));
    get().pushToast('Wallet disconnected', 'info');
  },

  favorites: [],
  toggleFavorite: (id) =>
    set((s) => ({
      favorites: s.favorites.includes(id)
        ? s.favorites.filter((x) => x !== id)
        : [...s.favorites, id],
    })),

  cart: [],
  addToCart: (item, mode = 'buy', rentDays) => {
    const existing = get().cart.find((c) => c.item.id === item.id);
    if (existing) {
      get().pushToast('Already in your cart', 'info');
      return;
    }
    set((s) => ({
      cart: [
        ...s.cart,
        { id: `${item.id}-${Date.now()}`, item, mode, rentDays, addedAt: Date.now() },
      ],
    }));
    get().pushToast('Added to Cart', 'success');
  },
  removeFromCart: (id) =>
    set((s) => ({ cart: s.cart.filter((c) => c.id !== id) })),
  clearCart: () => set({ cart: [] }),

  ownedItems: [],
  rentedItems: [],
  userListedGifts: [],

  completeCheckoutPurchase: (intent) => {
    set((s) => ({
      cart: intent.source === 'cart' ? [] : s.cart,
      checkoutIntent: null,
      activeSheet: 'none',
    }));
  },

  deals: [],
  createDeal: (deal) => {
    const newDeal: DealRecord = {
      ...deal,
      id: `deal-${Date.now().toString(36)}`,
      status: 'active',
      createdAt: Date.now(),
    };
    set((s) => ({ deals: [newDeal, ...s.deals] }));
    get().pushToast('Deal drafted locally (on-chain execution in Phase 3/4)', 'info');
  },

  offers: [],
  submitOffer: (offer) => {
    const newOffer: OfferRecord = {
      ...offer,
      id: `offer-${Date.now().toString(36)}`,
      status: 'active',
      createdAt: Date.now(),
    };
    set((s) => ({
      offers: [newOffer, ...s.offers],
      activeSheet: 'none',
      offerTargetItem: null,
    }));
    get().pushToast(`Offer prepared for ${offer.itemTitle}`, 'info');
  },

  toasts: [],
  pushToast: (text, type = 'info') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (toastTimer) clearTimeout(toastTimer);
    set({ toasts: [{ id, text, type }] });
    toastTimer = setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 2400);
  },
  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  preferredCoin: 'GRAM',
  setPreferredCoin: (preferredCoin) => set({ preferredCoin }),
}));
