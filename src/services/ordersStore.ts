import type { ChainNetworkId } from '../components/CurrencyIcon';

export type StarsOrderStatus =
  | 'awaiting_payment'
  | 'paid_pending_delivery'
  | 'delivered'
  | 'rejected'
  | 'expired';

export interface StarsOrderDTO {
  orderId: string;
  buyerTgId: string;
  buyerName: string;
  buyerUsername: string;
  product: 'stars' | 'premium';
  recipient: string;
  recipientName?: string;
  quantity: number;
  coin: 'GRAM' | 'USDT' | 'USDC';
  network: ChainNetworkId;
  decimals: number;
  amount: string;
  amountUnits: string;
  usdAmount: number;
  payAddress: string;
  txHash?: string;
  txUrl?: string;
  status: StarsOrderStatus;
  rejectReason?: string;
  expiresAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface PaymentRoutesDTO {
  GRAM: Array<{ network: ChainNetworkId; configured: boolean }>;
  USDT: Array<{ network: ChainNetworkId; configured: boolean }>;
  USDC: Array<{ network: ChainNetworkId; configured: boolean }>;
}

export interface StarsPricingDTO {
  routes: PaymentRoutesDTO;
  markupPercent: number;
}

export interface LivePriceQuoteDTO {
  quantity?: number;
  gram: number;
  ton: number;
  usd: number | null;
  rawGram: number;
  rawUsd: number | null;
  gramUsdRate: number | null;
  markupPercent: number;
  fetchedAt: number;
  routes?: PaymentRoutesDTO;
}

export interface LivePremiumPricesDTO {
  months3: LivePriceQuoteDTO;
  months6: LivePriceQuoteDTO;
  months12: LivePriceQuoteDTO;
  gramUsdRate: number | null;
  markupPercent: number;
  fetchedAt: number;
  routes: PaymentRoutesDTO;
}

export interface RecipientLookupDTO {
  username: string;
  name: string;
  photo: string;
  product: 'stars' | 'premium';
}

export function normalizeTelegramUsername(raw: string): string {
  let value = String(raw ?? '').trim();
  if (!value) return '';
  value = value.replace(/^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\//i, '');
  value = value.split(/[/?#]/)[0]?.trim() ?? '';
  value = value.replace(/^@+/, '').trim();
  return value;
}

export function isValidTelegramUsername(username: string): boolean {
  return /^[a-zA-Z0-9_]{5,32}$/.test(username);
}

export function getTelegramInitData(): string {
  return window.Telegram?.WebApp?.initData || '';
}

function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const initData = getTelegramInitData();
  return {
    ...(extra ?? {}),
    ...(initData ? { 'X-Telegram-Init-Data': initData } : {}),
  };
}

export async function requestTelegramWriteAccess(): Promise<boolean> {
  const tgWebApp = window.Telegram?.WebApp as
    | {
        initData?: string;
        version?: string;
        isVersionAtLeast?: (version: string) => boolean;
        requestWriteAccess?: (cb: (allowed: boolean) => void) => void;
      }
    | undefined;

  if (!tgWebApp?.requestWriteAccess) return true;

  // requestWriteAccess was introduced in Telegram WebApp Bot API 6.9
  const supportsWriteAccess =
    typeof tgWebApp.isVersionAtLeast === 'function'
      ? tgWebApp.isVersionAtLeast('6.9')
      : (() => {
          const [major = 0, minor = 0] = String(tgWebApp.version || '')
            .split('.')
            .map((part) => Number(part) || 0);
          return major > 6 || (major === 6 && minor >= 9);
        })();

  if (!supportsWriteAccess || !tgWebApp.initData) return true;

  return new Promise((resolve) => {
    try {
      tgWebApp.requestWriteAccess?.((allowed) => resolve(Boolean(allowed)));
    } catch {
      resolve(true);
    }
  });
}

export async function fetchStarsPricing(): Promise<StarsPricingDTO> {
  const res = await fetch('/api/stars/pricing');
  if (!res.ok) throw new Error(`Failed to load routes (HTTP ${res.status})`);
  return (await res.json()) as StarsPricingDTO;
}

export async function fetchLiveStarsQuote(quantity: number): Promise<LivePriceQuoteDTO> {
  const res = await fetch(
    `/api/stars/quote?product=stars&quantity=${encodeURIComponent(String(quantity))}`
  );
  const json = (await res.json().catch(() => ({}))) as LivePriceQuoteDTO & { error?: string };
  if (!res.ok || !Number.isFinite(Number(json.gram)) || Number(json.gram) <= 0) {
    throw new Error(json.error || `Could not fetch live Stars rate (HTTP ${res.status})`);
  }
  return json;
}

export async function fetchLivePremiumPrices(): Promise<LivePremiumPricesDTO> {
  const res = await fetch('/api/stars/premium-prices');
  const json = (await res.json().catch(() => ({}))) as LivePremiumPricesDTO & { error?: string };
  if (!res.ok || !json.months3 || !json.months6 || !json.months12) {
    throw new Error(json.error || `Could not fetch live Premium rates (HTTP ${res.status})`);
  }
  return json;
}

export async function lookupRecipientApi(
  product: 'stars' | 'premium',
  username: string,
  signal?: AbortSignal
): Promise<RecipientLookupDTO> {
  const res = await fetch(
    `/api/stars/recipient?product=${encodeURIComponent(product)}&username=${encodeURIComponent(username)}`,
    {
      headers: getAuthHeaders(),
      signal,
    }
  );
  const json = (await res.json().catch(() => ({}))) as {
    recipient?: RecipientLookupDTO;
    error?: string;
    code?: string;
  };
  if (!res.ok || !json.recipient) {
    throw new Error(
      json.error || (res.status === 404 ? 'No Telegram user found' : `Lookup failed (HTTP ${res.status})`)
    );
  }
  return json.recipient;
}

export async function createStarsOrderApi(input: {
  product: 'stars' | 'premium';
  recipient: string;
  quantity: number;
  coin: 'GRAM' | 'USDT' | 'USDC';
  network: ChainNetworkId;
}): Promise<StarsOrderDTO> {
  const res = await fetch('/api/stars/orders', {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  const json = (await res.json()) as { order?: StarsOrderDTO; error?: string };
  if (!res.ok || !json.order) {
    throw new Error(json.error || `Order failed (HTTP ${res.status})`);
  }
  return json.order;
}

export async function verifyOrderTxApi(
  orderId: string,
  txHash: string
): Promise<{ ok: boolean; order: StarsOrderDTO; adminNotified: boolean }> {
  const res = await fetch(`/api/stars/orders/${encodeURIComponent(orderId)}/verify-tx`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ txHash }),
  });
  const json = (await res.json()) as {
    ok?: boolean;
    order?: StarsOrderDTO;
    adminNotified?: boolean;
    error?: string;
  };
  if (!res.ok || !json.order) {
    throw new Error(json.error || `Verification failed (HTTP ${res.status})`);
  }
  return {
    ok: Boolean(json.ok),
    order: json.order,
    adminNotified: Boolean(json.adminNotified),
  };
}

export async function fetchMyOrdersApi(): Promise<StarsOrderDTO[]> {
  const initData = getTelegramInitData();
  if (!initData) {
    return [];
  }
  const res = await fetch('/api/stars/orders', {
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(json.error || `Could not load orders (HTTP ${res.status})`);
  }
  const json = (await res.json()) as { items?: StarsOrderDTO[] };
  return json.items ?? [];
}
