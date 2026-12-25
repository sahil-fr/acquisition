import {
  AttributeOption,
  AttributesByGiftResponse,
  BackendHealth,
  BundleItem,
  CollectionInfo,
  DataProvider,
  ExplorerActivityItem,
  GiftItem,
  MarketplaceItem,
  NumberItem,
  PaginatedResult,
  QueryParams,
  StickerItem,
  UsernameItem,
} from '../types/marketplace';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (HTTP ${res.status})`;
    let code = `HTTP_${res.status}`;
    try {
      const data = (await res.json()) as { error?: string; detail?: string; code?: string };
      message = data?.error || data?.detail || message;
      code = data?.code || code;
    } catch {
      // ignore non-JSON body
    }
    throw new ApiError(message, res.status, code);
  }

  return (await res.json()) as T;
}

function buildUrl(path: string, params: Record<string, string | number | undefined | null>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      usp.set(k, String(v));
    }
  }
  const qs = usp.toString();
  return qs ? `${path}?${qs}` : path;
}

interface RawCollectionAttributesResponse {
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
}

export class ApiDataProvider implements DataProvider {
  async getHealth(): Promise<BackendHealth> {
    return fetchJson<BackendHealth>('/api/health');
  }

  async getGifts(params: QueryParams = {}): Promise<PaginatedResult<GiftItem>> {
    const { search = '', sort = 'recent', filters = {}, cursor, limit = 20 } = params;

    let mode: 'onsale' | 'for_rent' | 'all' = 'all';
    if (filters.saleTypes?.length === 1) {
      if (filters.saleTypes[0] === 'for_rent') mode = 'for_rent';
      else if (filters.saleTypes[0] === 'for_sale') mode = 'onsale';
    }

    const collectionAddress =
      filters.collections?.length === 1 ? filters.collections[0] : undefined;
    const collectionsList =
      filters.collections && filters.collections.length > 1
        ? filters.collections.join(',')
        : undefined;

    const url = buildUrl('/api/gifts', {
      mode,
      cursor: cursor ?? undefined,
      limit,
      sort,
      search: search.trim() || undefined,
      collection_address: collectionAddress,
      collections_list: collectionsList,
      model: filters.models?.[0],
      backdrop: filters.backdrops?.[0],
      symbol: filters.symbols?.[0],
      min_price: filters.priceMin || undefined,
      max_price: filters.priceMax || undefined,
    });

    return fetchJson<PaginatedResult<GiftItem>>(url);
  }

  async getNumbers(params: QueryParams = {}): Promise<PaginatedResult<NumberItem>> {
    const { search = '', sort = 'price_asc', saleType = 'for_sale', cursor, limit = 50 } = params;
    const mode = saleType === 'for_rent' ? 'for_rent' : 'for_sale';
    const url = buildUrl('/api/numbers', {
      mode,
      cursor: cursor ?? undefined,
      limit,
      sort,
      search: search.trim() || undefined,
    });
    return fetchJson<PaginatedResult<NumberItem>>(url);
  }

  async getUsernames(params: QueryParams = {}): Promise<PaginatedResult<UsernameItem>> {
    const { search = '', sort = 'price_asc', saleType = 'for_sale', cursor, limit = 50 } = params;
    const mode =
      saleType === 'for_rent'
        ? 'for_rent'
        : saleType === 'for_auction'
          ? 'for_auction'
          : 'for_sale';
    const url = buildUrl('/api/usernames', {
      mode,
      cursor: cursor ?? undefined,
      limit,
      sort,
      search: search.trim() || undefined,
    });
    return fetchJson<PaginatedResult<UsernameItem>>(url);
  }

  async getBundles(_params: QueryParams = {}): Promise<PaginatedResult<BundleItem>> {
    // Marketapp API does not expose a bundles endpoint; return empty state honestly.
    return { items: [], total: 0, hasMore: false };
  }

  async getStickers(_params: QueryParams = {}): Promise<PaginatedResult<StickerItem>> {
    // Marketapp API does not expose a stickers endpoint; return empty state honestly.
    return { items: [], total: 0, hasMore: false };
  }

  async getCollections(search = '', type: 'gifts' | 'all' = 'gifts'): Promise<CollectionInfo[]> {
    const url = buildUrl('/api/collections', {
      type,
      search: search.trim() || undefined,
    });
    const res = await fetchJson<{ items: CollectionInfo[]; total: number }>(url);
    return res.items;
  }

  async getAttributes(
    category: 'backdrop' | 'symbol' | 'model',
    search = '',
    collectionAddress?: string
  ): Promise<AttributeOption[]> {
    let targetAddr = collectionAddress;
    if (!targetAddr) {
      const cols = await this.getCollections('', 'gifts');
      targetAddr = cols[0]?.address;
    }
    if (!targetAddr) return [];

    const data = await fetchJson<RawCollectionAttributesResponse>(
      `/api/collections/${encodeURIComponent(targetAddr)}/attributes`
    );

    const group = data.attributes.find(
      (a) => a.trait_type.toLowerCase() === category.toLowerCase()
    );
    if (!group) return [];

    const parseAttrPrice = (raw: string | undefined): number | null => {
      if (!raw) return null;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) return null;
      return !raw.includes('.') && n >= 1_000_000 ? Number((n / 1e9).toFixed(4)) : n;
    };

    const q = search.trim().toLowerCase();
    return group.values
      .filter((v) => !q || v.value.toLowerCase().includes(q))
      .map((v) => ({
        id: `${category}-${v.value}`,
        category,
        name: v.value,
        count: v.count ?? 0,
        perc: v.perc,
        floorPrice: parseAttrPrice(v.floor),
        rentFloorPrice: parseAttrPrice(v.rent_floor),
      }));
  }

  async getAttributesByGift(
    giftName?: string,
    collectionAddress?: string
  ): Promise<AttributesByGiftResponse> {
    const url = buildUrl('/api/attributes/by-gift', {
      gift: giftName?.trim() || undefined,
      collection_address: collectionAddress?.trim() || undefined,
    });
    return fetchJson<AttributesByGiftResponse>(url);
  }

  async getItem(id: string): Promise<MarketplaceItem | null> {
    try {
      const info = await fetchJson<{
        address: string;
        collection_address: string;
        name: string;
        real_owner: string | null;
        attributes: Array<{ trait_type: string; value: string | number }>;
        status: string;
        status_details: Record<string, unknown>;
      }>(`/api/items/${encodeURIComponent(id)}`);

      if (!info) return null;
      const hashMatch = info.name.match(/^(.*?)\s*#(\d+)\s*$/);
      const baseName = hashMatch ? hashMatch[1].trim() : info.name;
      const num = hashMatch ? Number(hashMatch[2]) : 0;
      const slug = num
        ? `${baseName.toLowerCase().replace(/[^a-z0-9]/g, '')}-${num}`
        : undefined;
      const findAttr = (t: string) => {
        const hit = info.attributes.find((a) => a.trait_type.toLowerCase() === t);
        return hit ? String(hit.value) : '—';
      };

      const sd = info.status_details ?? {};
      const parseVal = (raw: unknown) => {
        const n = Number(raw);
        if (!Number.isFinite(n) || n <= 0) return 0;
        return typeof raw === 'string' && !raw.includes('.') && n >= 1_000_000
          ? Number((n / 1e9).toFixed(4))
          : n;
      };

      if (info.name.startsWith('+888')) {
        return {
          id: info.address,
          kind: 'number',
          phoneNumber: info.name,
          saleType: info.status === 'for_rent' ? 'for_rent' : 'for_sale',
          currency: (sd.currency as 'TON' | 'GRAM' | 'USDT') || 'TON',
          price: parseVal(sd.price ?? sd.price_per_day),
          marketplace: 'Marketapp',
          ownerAddress: info.real_owner ?? '',
          nftAddress: info.address,
          floorPrice: null,
          description: `Anonymous Telegram number ${info.name}.`,
          history: [],
          createdAt: Date.now(),
        };
      }

      if (info.name.startsWith('@')) {
        return {
          id: info.address,
          kind: 'username',
          handle: info.name,
          saleType:
            info.status === 'on_auction'
              ? 'for_auction'
              : info.status === 'for_rent'
                ? 'for_rent'
                : 'for_sale',
          currency: (sd.currency as 'TON' | 'GRAM' | 'USDT') || 'TON',
          price: parseVal(sd.price ?? sd.max_bid ?? sd.price_per_day),
          timeLeftText: info.status.replace(/_/g, ' '),
          marketplace: 'Marketapp',
          ownerAddress: info.real_owner ?? '',
          nftAddress: info.address,
          floorPrice: null,
          description: `Telegram collectible username ${info.name}.`,
          history: [],
          createdAt: Date.now(),
        };
      }

      return {
        id: info.address,
        kind: 'gift',
        name: baseName,
        number: num,
        slug,
        collectionId: info.collection_address,
        collectionName: baseName,
        saleType:
          info.status === 'for_rent'
            ? 'for_rent'
            : info.status === 'on_auction'
              ? 'for_auction'
              : info.status === 'for_sale' || info.status === 'for_sale_and_rent'
                ? 'for_sale'
                : 'not_for_sale',
        giftType: 'onchain',
        marketplace: 'Marketapp',
        currency: (sd.currency as 'TON' | 'GRAM' | 'USDT') || 'TON',
        price: parseVal(sd.price ?? sd.price_per_day),
        floorPrice: null,
        ownerAddress: info.real_owner ?? '',
        nftAddress: info.address,
        description: `${info.name} on Marketapp.`,
        model: { name: findAttr('model'), rarityPercent: null, floorPrice: null },
        backdrop: { name: findAttr('backdrop'), rarityPercent: null, floorPrice: null },
        symbol: { name: findAttr('symbol'), rarityPercent: null, floorPrice: null },
        lottieKey: slug ?? baseName.toLowerCase().replace(/\s+/g, ''),
        accentColor: '#2F6BFF',
        createdAt: Date.now(),
        history: [],
      };
    } catch {
      return null;
    }
  }

  async getExplorerFeed(): Promise<ExplorerActivityItem[]> {
    const res = await fetchJson<{ items: ExplorerActivityItem[] }>('/api/events?limit=25');
    return res.items;
  }
}

export const apiDataProvider = new ApiDataProvider();
export const dataProvider: DataProvider = apiDataProvider;

export function parseAttrNanoPrice(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return !raw.includes('.') && n >= 1_000_000 ? Number((n / 1e9).toFixed(4)) : n;
}
