export type BottomNavTab = 'market' | 'stars' | 'explorer' | 'cart' | 'my-items';

export type MarketSubTab =
  | 'gifts'
  | 'numbers'
  | 'usernames'
  | 'deals'
  | 'bundles'
  | 'stickers';

export type SaleType = 'for_sale' | 'for_rent' | 'for_auction' | 'not_for_sale';
export type GiftOriginType = 'onchain' | 'offchain';
export type MarketplaceSource = 'Acquisition' | 'Marketapp' | 'MRKT' | 'Fragment' | 'Tonnel';
export type CurrencyCode = 'TON' | 'GRAM' | 'USDT' | 'USDC';

export type SortOption =
  | 'price_asc'
  | 'price_desc'
  | 'recent'
  | 'rarity_asc'
  | 'rent_asc';

export interface GiftAttribute {
  name: string;
  rarityPercent: number | null;
  floorPrice: number | null;
  color?: string;
  secondaryColor?: string;
  iconKey?: string;
}

export interface ItemHistoryEvent {
  id: string;
  type: 'sale' | 'offer' | 'rent' | 'list' | 'mint';
  price: number;
  currency: CurrencyCode;
  usdValue?: number | null;
  date: string;
  actor: string;
  counterparty?: string;
  days?: number;
}

export interface GiftItem {
  id: string;
  kind: 'gift';
  name: string;
  number: number;
  slug?: string;
  collectionId: string;
  collectionName: string;
  saleType: SaleType;
  giftType: GiftOriginType;
  marketplace: MarketplaceSource;
  currency: CurrencyCode;
  price: number;
  rentPricePerDay?: number;
  rentPricePerDayNano?: string;
  rentMinDays?: number;
  rentMaxDays?: number;
  rentMinDurationSec?: number;
  rentMaxDurationSec?: number;
  discountPerDay?: number;
  isSellableDuringRent?: boolean;
  autoRelist?: boolean;
  listedAgoText?: string;
  floorPrice: number | null;
  ownerAddress: string;
  nftAddress: string;
  description: string;
  model: GiftAttribute;
  backdrop: GiftAttribute;
  symbol: GiftAttribute;
  lottieKey: string;
  accentColor: string;
  createdAt: number;
  likes?: number;
  history: ItemHistoryEvent[];
}

export interface NumberItem {
  id: string;
  kind: 'number';
  phoneNumber: string;
  saleType: 'for_sale' | 'for_rent';
  currency: CurrencyCode;
  price: number;
  approxTonValue?: number | null;
  rentPricePerDay?: number;
  rentPricePerDayNano?: string;
  rentMinDays?: number;
  rentMaxDays?: number;
  rentMinDurationSec?: number;
  rentMaxDurationSec?: number;
  discountPerDay?: number;
  isSellableDuringRent?: boolean;
  hasWarningInfo?: boolean;
  marketplace: MarketplaceSource;
  ownerAddress: string;
  nftAddress: string;
  floorPrice: number | null;
  description: string;
  history: ItemHistoryEvent[];
  createdAt: number;
}

export interface UsernameItem {
  id: string;
  kind: 'username';
  handle: string;
  saleType: 'for_sale' | 'for_auction' | 'for_rent';
  currency: CurrencyCode;
  price: number;
  nextBid?: number;
  lastSale?: number | null;
  timeLeftText: string;
  rentPricePerDay?: number;
  rentPricePerDayNano?: string;
  rentMinDays?: number;
  rentMaxDays?: number;
  rentMinDurationSec?: number;
  rentMaxDurationSec?: number;
  discountPerDay?: number;
  isSellableDuringRent?: boolean;
  marketplace: MarketplaceSource;
  ownerAddress: string;
  nftAddress: string;
  floorPrice: number | null;
  description: string;
  history: ItemHistoryEvent[];
  createdAt: number;
}

export interface BundleItem {
  id: string;
  kind: 'bundle';
  title: string;
  itemsCount: number;
  previewKeys: string[];
  backdropColors: string[];
  price: number;
  currency: CurrencyCode;
  discountPercent: number;
  sellerAddress: string;
  marketplace: MarketplaceSource;
  createdAt: number;
}

export interface StickerItem {
  id: string;
  kind: 'sticker';
  packName: string;
  stickerName: string;
  edition: string;
  price: number;
  currency: CurrencyCode;
  floorPrice: number | null;
  marketplace: MarketplaceSource;
  lottieKey: string;
  backdropColor: string;
  ownerAddress: string;
  createdAt: number;
}

export type MarketplaceItem = GiftItem | NumberItem | UsernameItem;

export interface CollectionInfo {
  id: string;
  address: string;
  name: string;
  iconKey?: string;
  accentColor?: string;
  volume24h?: number | null;
  volume7d?: number | null;
  volume30d?: number | null;
  change24hPercent?: number | null;
  floorPrice: number | null;
  rentFloorPrice?: number | null;
  forRent?: number | null;
  totalSupply: number | null;
  owners?: number | null;
  listedCount: number | null;
  onSaleOnchain?: number | null;
}

export interface AttributeOption {
  id: string;
  category: 'backdrop' | 'symbol' | 'model';
  name: string;
  floorPrice: number | null;
  rentFloorPrice?: number | null;
  perc?: number;
  count: number;
  color?: string;
  secondaryColor?: string;
  iconKey?: string;
}

export interface ChangesBackdropItem {
  name: string;
  backdropId?: number;
  rarity?: number;
  rarityPermille?: number;
  hex?: {
    centerColor?: string;
    edgeColor?: string;
    patternColor?: string;
    textColor?: string;
  };
}

export interface AttributesByGiftResponse {
  collectionAddress: string;
  collectionName: string;
  giftName: string;
  attributes: Array<{
    trait_type: string;
    values: Array<{
      value: string;
      count: number;
      perc: number;
      floor: string;
      rent_floor: string;
    }>;
  }>;
  backdrops: ChangesBackdropItem[];
}

export interface FilterState {
  saleTypes: SaleType[];
  giftTypes: GiftOriginType[];
  marketplaces: MarketplaceSource[];
  coins: CurrencyCode[];
  ownership: ('all' | 'verified' | 'instant_sell')[];
  priceMin: string;
  priceMax: string;
  collections: string[];
  backdrops: string[];
  symbols: string[];
  models: string[];
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page?: number;
  nextCursor?: string | null;
  hasMore: boolean;
  note?: string;
}

export interface DealRecord {
  id: string;
  counterpartyAddress: string;
  yourOfferItemIds: string[];
  youGetItemIds: string[];
  surchargeAmount: number;
  surchargeCurrency: CurrencyCode;
  status: 'active' | 'pending' | 'completed' | 'cancelled';
  createdAt: number;
}

export interface OfferRecord {
  id: string;
  itemId: string;
  itemTitle: string;
  itemKind: 'gift' | 'number' | 'username';
  currency: CurrencyCode;
  amount: number;
  durationValue: number;
  durationUnit: 'Hours' | 'Days';
  status: 'active' | 'accepted' | 'expired';
  createdAt: number;
}

export interface CartItem {
  id: string;
  item: MarketplaceItem;
  mode: 'buy' | 'rent';
  rentDays?: number;
  addedAt: number;
}

export interface CheckoutBreakdown {
  basePrice: number;
  platformFeeRate: number; // 0.02 (2%)
  platformFee: number;
  networkFee: number;
  networkFeeRefundEstimate: number;
  totalPayable: number;
  currency: CurrencyCode;
  usdEquivalent: number;
}

export interface ExplorerActivityItem {
  id: string;
  eventType: 'sale' | 'rent' | 'bid' | 'deal' | 'mint';
  title: string;
  subtitle: string;
  price: number | null;
  currency: CurrencyCode;
  marketplace: MarketplaceSource;
  timestampText: string;
  lottieKey?: string;
  accentColor: string;
  targetItemId?: string;
}

export interface QueryParams {
  search?: string;
  sort?: SortOption;
  filters?: Partial<FilterState>;
  saleType?: SaleType | 'all';
  cursor?: string | null;
  page?: number;
  limit?: number;
}

export interface BackendHealth {
  ok: boolean;
  config: {
    marketappTokenConfigured: boolean;
    botTokenConfigured: boolean;
    feeWalletConfigured: boolean;
  };
  feeBps: number;
}

export interface DataProvider {
  getHealth(): Promise<BackendHealth>;
  getGifts(params?: QueryParams): Promise<PaginatedResult<GiftItem>>;
  getNumbers(params?: QueryParams): Promise<PaginatedResult<NumberItem>>;
  getUsernames(params?: QueryParams): Promise<PaginatedResult<UsernameItem>>;
  getBundles(params?: QueryParams): Promise<PaginatedResult<BundleItem>>;
  getStickers(params?: QueryParams): Promise<PaginatedResult<StickerItem>>;
  getCollections(search?: string, type?: 'gifts' | 'all'): Promise<CollectionInfo[]>;
  getAttributes(
    category: 'backdrop' | 'symbol' | 'model',
    search?: string,
    collectionAddress?: string
  ): Promise<AttributeOption[]>;
  getItem(id: string): Promise<MarketplaceItem | null>;
  getExplorerFeed(): Promise<ExplorerActivityItem[]>;
}
