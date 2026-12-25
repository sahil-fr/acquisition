// Exact Marketapp OpenAPI response types (https://api.marketapp.org/docs/openapi.json)

export interface MarketappCollectionStats {
  items: number | null;
  floor: string | null;
  rent_floor: string | null;
  for_rent: number | null;
  volume7d: string | null;
  volume30d: string | null;
  owners: number | null;
  on_sale_all: number | null;
  on_sale_onchain: number | null;
}

export interface MarketappCollection {
  name: string;
  address: string;
  extra_data: MarketappCollectionStats;
}

export interface MarketappAttributeValue {
  value: string;
  count: number;
  perc: number;
  floor: string;
  rent_floor: string;
}

export interface MarketappCollectionAttribute {
  trait_type: string;
  values: MarketappAttributeValue[];
}

export interface MarketappCollectionAttributesResponse {
  attributes: MarketappCollectionAttribute[];
}

export interface MarketappNftAttribute {
  trait_type: string;
  value: string | number;
}

export interface MarketappNftItem {
  address: string;
  name: string;
  collection_address: string;
  owner: string;
  real_owner: string;
  min_bid: string;
  max_bid: string;
  currency: 'GRAM' | 'TON' | 'USDT';
  attributes: MarketappNftAttribute[];
  item_num: number | null;
  listed_at: number | null;
  is_restricted?: boolean | null;
}

export interface MarketappRentItem {
  nft_address: string;
  nft_name: string;
  owner: string;
  attributes: MarketappNftAttribute[];
  min_duration: number;
  max_duration: number;
  price_per_day: string;
  discount_per_day: number;
  listed_at: number | null;
  is_sellable_during_rent?: boolean;
  agent_address?: string | null;
}

export interface MarketappPaginated<T> {
  cursor: string | null;
  items: T[];
}

export interface MarketappNftInfoResponse {
  address: string;
  collection_address: string;
  name: string;
  real_owner: string | null;
  attributes: MarketappNftAttribute[];
  status:
    | 'for_sale'
    | 'on_auction'
    | 'for_rent'
    | 'rented'
    | 'for_sale_and_rent'
    | 'expired'
    | 'not_for_sale';
  status_details: Record<string, unknown>;
}

export interface MarketappGiftEventItem {
  address: string;
  name: string;
  collection_address: string;
  ts: number;
  type: 'put_on_sale' | 'cancel' | 'sold';
  type_data: Record<string, unknown>;
}

export interface MarketappRentEventItem {
  address: string;
  name: string;
  collection_address: string;
  ts: number;
  type: 'put_on_rent' | 'rented' | 'cancel';
  type_data: Record<string, unknown>;
}

/**
 * Convert nanogram/nano string (1e9) or human-readable decimal string to number.
 * Returns null if empty or invalid.
 */
export function parseNanoOrDecimal(raw: string | number | null | undefined, assumeNano = true): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  if (!assumeNano) return num;
  // Marketapp returns nanograms for prices/min_bid/price_per_day (integers >= 1e6 for >=0.001 TON)
  if (typeof raw === 'string' && !raw.includes('.') && Math.abs(num) >= 1_000_000) {
    return Number((num / 1e9).toFixed(4));
  }
  return num;
}

/**
 * Build Fragment gift slug: gift name in lowercase without spaces + "-" + number
 */
export function buildGiftSlug(name: string, itemNum?: number | null): string | null {
  const cleaned = name.trim();
  const hashMatch = cleaned.match(/^(.*?)\s*#(\d+)\s*$/);
  const baseName = hashMatch ? hashMatch[1] : cleaned;
  const num = hashMatch ? Number(hashMatch[2]) : itemNum;
  if (!baseName || num === null || num === undefined || !Number.isFinite(num)) {
    return null;
  }
  const slugBase = baseName.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!slugBase) return null;
  return `${slugBase}-${num}`;
}

export function splitGiftNameAndNumber(name: string, itemNum?: number | null): {
  baseName: string;
  number: number;
} {
  const hashMatch = name.trim().match(/^(.*?)\s*#(\d+)\s*$/);
  if (hashMatch) {
    return { baseName: hashMatch[1].trim(), number: Number(hashMatch[2]) };
  }
  return {
    baseName: name.trim(),
    number: itemNum !== null && itemNum !== undefined ? itemNum : 0,
  };
}

export function findAttrValue(
  attrs: MarketappNftAttribute[] | undefined,
  traitName: string
): string | null {
  if (!attrs?.length) return null;
  const lower = traitName.toLowerCase();
  const match = attrs.find((a) => a.trait_type.toLowerCase() === lower);
  return match ? String(match.value) : null;
}

export function mapCollection(c: MarketappCollection) {
  const ed = c.extra_data;
  return {
    id: c.address,
    address: c.address,
    name: c.name,
    floorPrice: parseNanoOrDecimal(ed?.floor, true),
    rentFloorPrice: parseNanoOrDecimal(ed?.rent_floor, true),
    volume7d: parseNanoOrDecimal(ed?.volume7d, true),
    volume30d: parseNanoOrDecimal(ed?.volume30d, true),
    forRent: ed?.for_rent ?? null,
    totalSupply: ed?.items ?? null,
    owners: ed?.owners ?? null,
    listedCount: ed?.on_sale_all ?? null,
    onSaleOnchain: ed?.on_sale_onchain ?? null,
  };
}

export function mapGiftOnSale(
  item: MarketappNftItem,
  collectionNameByAddr: Map<string, string>
) {
  const { baseName, number } = splitGiftNameAndNumber(item.name, item.item_num);
  const slug = buildGiftSlug(item.name, item.item_num);
  const minBid = parseNanoOrDecimal(item.min_bid, true);
  const maxBid = parseNanoOrDecimal(item.max_bid, true);
  const isAuction = minBid !== null && maxBid !== null && maxBid > minBid && minBid > 0;
  const price = maxBid && maxBid > 0 ? maxBid : minBid ?? 0;
  const model = findAttrValue(item.attributes, 'Model');
  const backdrop = findAttrValue(item.attributes, 'Backdrop');
  const symbol = findAttrValue(item.attributes, 'Symbol');

  return {
    id: item.address,
    kind: 'gift' as const,
    name: baseName,
    number,
    slug: slug ?? undefined,
    collectionId: item.collection_address,
    collectionName: collectionNameByAddr.get(item.collection_address) ?? baseName,
    saleType: isAuction ? ('for_auction' as const) : ('for_sale' as const),
    giftType: 'onchain' as const,
    marketplace: 'Marketapp' as const,
    currency: item.currency || 'TON',
    price,
    floorPrice: null,
    ownerAddress: item.real_owner || item.owner,
    nftAddress: item.address,
    description: `${baseName}${number ? ` #${number}` : ''} listed on Marketapp.`,
    model: { name: model ?? '—', rarityPercent: null, floorPrice: null },
    backdrop: { name: backdrop ?? '—', rarityPercent: null, floorPrice: null },
    symbol: { name: symbol ?? '—', rarityPercent: null, floorPrice: null },
    lottieKey: slug ?? baseName.toLowerCase().replace(/\s+/g, ''),
    accentColor: '#2F6BFF',
    createdAt: item.listed_at ? item.listed_at * 1000 : Date.now(),
    history: [],
    rawAttributes: item.attributes,
  };
}

export function mapGiftRent(
  item: MarketappRentItem,
  collectionNameByAddr: Map<string, string>
) {
  const { baseName, number } = splitGiftNameAndNumber(item.nft_name, null);
  const slug = buildGiftSlug(item.nft_name, null);
  const pricePerDayNano = item.price_per_day;
  const pricePerDay = parseNanoOrDecimal(item.price_per_day, true) ?? 0;
  const minDays = Math.max(1, Math.round(item.min_duration / 86400));
  const maxDays = Math.max(minDays, Math.round(item.max_duration / 86400));
  const model = findAttrValue(item.attributes, 'Model');
  const backdrop = findAttrValue(item.attributes, 'Backdrop');
  const symbol = findAttrValue(item.attributes, 'Symbol');

  return {
    id: item.nft_address,
    kind: 'gift' as const,
    name: baseName,
    number,
    slug: slug ?? undefined,
    collectionId: '',
    collectionName: collectionNameByAddr.get(item.nft_address) ?? baseName,
    saleType: 'for_rent' as const,
    giftType: 'onchain' as const,
    marketplace: 'Marketapp' as const,
    currency: 'GRAM' as const,
    price: pricePerDay,
    rentPricePerDay: pricePerDay,
    rentPricePerDayNano: pricePerDayNano,
    rentMinDays: minDays,
    rentMaxDays: maxDays,
    rentMinDurationSec: item.min_duration,
    rentMaxDurationSec: item.max_duration,
    discountPerDay: item.discount_per_day,
    isSellableDuringRent: Boolean(item.is_sellable_during_rent),
    floorPrice: null,
    ownerAddress: item.owner,
    nftAddress: item.nft_address,
    description: `${item.nft_name} available for rent on Marketapp.`,
    model: { name: model ?? '—', rarityPercent: null, floorPrice: null },
    backdrop: { name: backdrop ?? '—', rarityPercent: null, floorPrice: null },
    symbol: { name: symbol ?? '—', rarityPercent: null, floorPrice: null },
    lottieKey: slug ?? baseName.toLowerCase().replace(/\s+/g, ''),
    accentColor: '#2F6BFF',
    createdAt: item.listed_at ? item.listed_at * 1000 : Date.now(),
    history: [],
    rawAttributes: item.attributes,
  };
}

export function mapNumberOnSale(item: MarketappNftItem) {
  const minBid = parseNanoOrDecimal(item.min_bid, true);
  const maxBid = parseNanoOrDecimal(item.max_bid, true);
  const price = maxBid && maxBid > 0 ? maxBid : minBid ?? 0;
  return {
    id: item.address,
    kind: 'number' as const,
    phoneNumber: item.name,
    saleType: 'for_sale' as const,
    currency: item.currency || 'TON',
    price,
    hasWarningInfo: Boolean(item.is_restricted),
    marketplace: 'Marketapp' as const,
    ownerAddress: item.real_owner || item.owner,
    nftAddress: item.address,
    floorPrice: null,
    description: `Anonymous Telegram number ${item.name}.`,
    history: [],
    createdAt: item.listed_at ? item.listed_at * 1000 : Date.now(),
  };
}

export function mapNumberRent(item: MarketappRentItem) {
  const pricePerDay = parseNanoOrDecimal(item.price_per_day, true) ?? 0;
  const minDays = Math.max(1, Math.round(item.min_duration / 86400));
  const maxDays = Math.max(minDays, Math.round(item.max_duration / 86400));
  return {
    id: item.nft_address,
    kind: 'number' as const,
    phoneNumber: item.nft_name,
    saleType: 'for_rent' as const,
    currency: 'GRAM' as const,
    price: pricePerDay,
    rentPricePerDay: pricePerDay,
    rentPricePerDayNano: item.price_per_day,
    rentMinDays: minDays,
    rentMaxDays: maxDays,
    rentMinDurationSec: item.min_duration,
    rentMaxDurationSec: item.max_duration,
    discountPerDay: item.discount_per_day,
    isSellableDuringRent: Boolean(item.is_sellable_during_rent),
    marketplace: 'Marketapp' as const,
    ownerAddress: item.owner,
    nftAddress: item.nft_address,
    floorPrice: null,
    description: `Anonymous Telegram number ${item.nft_name} available for rent.`,
    history: [],
    createdAt: item.listed_at ? item.listed_at * 1000 : Date.now(),
  };
}

export function mapUsernameOnSale(item: MarketappNftItem) {
  const minBid = parseNanoOrDecimal(item.min_bid, true);
  const maxBid = parseNanoOrDecimal(item.max_bid, true);
  const isAuction = minBid !== null && maxBid !== null && maxBid > minBid && minBid > 0;
  const price = maxBid && maxBid > 0 ? maxBid : minBid ?? 0;
  const handle = item.name.startsWith('@') ? item.name : `@${item.name}`;

  return {
    id: item.address,
    kind: 'username' as const,
    handle,
    saleType: isAuction ? ('for_auction' as const) : ('for_sale' as const),
    currency: item.currency || 'TON',
    price,
    nextBid: isAuction ? (minBid ?? undefined) : undefined,
    lastSale: null,
    timeLeftText: isAuction ? 'Auction' : 'Fixed price',
    marketplace: 'Marketapp' as const,
    ownerAddress: item.real_owner || item.owner,
    nftAddress: item.address,
    floorPrice: null,
    description: `Telegram collectible username ${handle}.`,
    history: [],
    createdAt: item.listed_at ? item.listed_at * 1000 : Date.now(),
  };
}

export function mapUsernameRent(item: MarketappRentItem) {
  const pricePerDay = parseNanoOrDecimal(item.price_per_day, true) ?? 0;
  const minDays = Math.max(1, Math.round(item.min_duration / 86400));
  const maxDays = Math.max(minDays, Math.round(item.max_duration / 86400));
  const handle = item.nft_name.startsWith('@') ? item.nft_name : `@${item.nft_name}`;

  return {
    id: item.nft_address,
    kind: 'username' as const,
    handle,
    saleType: 'for_rent' as const,
    currency: 'GRAM' as const,
    price: pricePerDay,
    rentPricePerDay: pricePerDay,
    rentPricePerDayNano: item.price_per_day,
    rentMinDays: minDays,
    rentMaxDays: maxDays,
    rentMinDurationSec: item.min_duration,
    rentMaxDurationSec: item.max_duration,
    discountPerDay: item.discount_per_day,
    isSellableDuringRent: Boolean(item.is_sellable_during_rent),
    lastSale: null,
    timeLeftText: `${minDays}–${maxDays}d`,
    marketplace: 'Marketapp' as const,
    ownerAddress: item.owner,
    nftAddress: item.nft_address,
    floorPrice: null,
    description: `Telegram collectible username ${handle} available for rent.`,
    history: [],
    createdAt: item.listed_at ? item.listed_at * 1000 : Date.now(),
  };
}
