import crypto from 'crypto';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase.ts';
import {
  fetchFragmentPremiumPrices,
  fetchFragmentStarsPrice,
  resolveOrderCoinAmount,
} from './fragmentPrices.ts';

export type OrderProduct = 'stars' | 'premium';
export type PaymentCoin = 'GRAM' | 'USDT' | 'USDC';
export type PaymentNetwork = 'ton' | 'polygon' | 'ethereum' | 'bsc' | 'tron' | 'base';
export type OrderStatus =
  | 'awaiting_payment'
  | 'paid_pending_delivery'
  | 'delivered'
  | 'rejected'
  | 'expired';

export interface StarsOrder {
  orderId: string;
  buyerTgId: string;
  buyerName: string;
  buyerUsername: string;
  product: OrderProduct;
  recipient: string;
  quantity: number; // Stars count (50..10_000_000) or Premium months (3, 6, 12)
  coin: PaymentCoin;
  network: PaymentNetwork;
  decimals: number;
  amount: string; // Human decimal exact unique amount (e.g. "12.501423")
  amountUnits: string; // Atomic integer units (stringified bigint)
  usdAmount: number;
  payAddress: string;
  txHash?: string;
  txUrl?: string;
  status: OrderStatus;
  rejectReason?: string;
  adminMessageId?: number;
  adminProcessedBy?: string;
  expiresAt: number; // Unix ms (createdAt + 30 min)
  createdAt: number; // Unix ms
  updatedAt: number; // Unix ms
}

export interface PricingConfig {
  starPriceUsd: number; // USD per 1 Star
  premium3Usd: number;
  premium6Usd: number;
  premium12Usd: number;
  gramPriceUsd: number;
  updatedAt: number;
}

interface OrderRow {
  order_id: string;
  buyer_tg_id: string;
  buyer_name: string | null;
  buyer_username: string | null;
  product: string;
  recipient: string;
  quantity: number | string;
  coin: string;
  network: string;
  decimals: number;
  amount: string;
  amount_units: string;
  usd_amount: number | string;
  pay_address: string;
  tx_hash: string | null;
  tx_url: string | null;
  status: string;
  reject_reason: string | null;
  admin_message_id: number | string | null;
  admin_processed_by: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

interface PricingRow {
  star_price_usd: number | string;
  premium_3_usd: number | string;
  premium_6_usd: number | string;
  premium_12_usd: number | string;
  gram_price_usd: number | string;
  updated_at: string;
}

export const ORDER_TTL_MS = 30 * 60_000; // 30 minutes

export const SUPPORTED_PAYMENT_ROUTES: Record<PaymentCoin, PaymentNetwork[]> = {
  GRAM: ['ton'],
  USDT: ['ton', 'polygon', 'ethereum', 'bsc', 'tron'],
  USDC: ['ethereum', 'base', 'polygon'],
};

const DEFAULT_PRICING: PricingConfig = {
  starPriceUsd: 0.018,
  premium3Usd: 12.99,
  premium6Usd: 17.99,
  premium12Usd: 29.99,
  gramPriceUsd: 1.5,
  updatedAt: Date.now(),
};

function mapOrderRow(row: OrderRow): StarsOrder {
  return {
    orderId: row.order_id,
    buyerTgId: row.buyer_tg_id,
    buyerName: row.buyer_name || '',
    buyerUsername: row.buyer_username || '',
    product: row.product === 'premium' ? 'premium' : 'stars',
    recipient: row.recipient,
    quantity: Number(row.quantity),
    coin: (row.coin === 'USDT' || row.coin === 'USDC' ? row.coin : 'GRAM'),
    network: row.network as PaymentNetwork,
    decimals: Number(row.decimals),
    amount: row.amount,
    amountUnits: row.amount_units,
    usdAmount: Number(row.usd_amount),
    payAddress: row.pay_address,
    txHash: row.tx_hash ?? undefined,
    txUrl: row.tx_url ?? undefined,
    status: row.status as OrderStatus,
    rejectReason: row.reject_reason ?? undefined,
    adminMessageId:
      row.admin_message_id !== null && row.admin_message_id !== undefined
        ? Number(row.admin_message_id)
        : undefined,
    adminProcessedBy: row.admin_processed_by ?? undefined,
    expiresAt: Date.parse(row.expires_at),
    createdAt: Date.parse(row.created_at),
    updatedAt: Date.parse(row.updated_at),
  };
}

function mapPricingRow(row: PricingRow): PricingConfig {
  return {
    starPriceUsd: Number(row.star_price_usd),
    premium3Usd: Number(row.premium_3_usd),
    premium6Usd: Number(row.premium_6_usd),
    premium12Usd: Number(row.premium_12_usd),
    gramPriceUsd: Number(row.gram_price_usd),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  };
}

export function getDecimalsForRoute(coin: PaymentCoin, network: PaymentNetwork): number {
  if (coin === 'GRAM') return 9;
  if (coin === 'USDT' && network === 'bsc') return 18;
  return 6; // USDT on TON/Polygon/Ethereum/TRON and USDC on Ethereum/Base/Polygon
}

export function getReceiveAddress(network: PaymentNetwork): string {
  if (network === 'ton') {
    return (
      process.env.TON_ADDRESS?.trim() ||
      process.env.FEE_WALLET?.trim() ||
      ''
    );
  }
  if (network === 'tron') {
    return process.env.TRON_ADDRESS?.trim() || '';
  }
  // ethereum, polygon, bsc, base
  return process.env.EVM_ADDRESS?.trim() || '';
}

export async function getPricing(): Promise<PricingConfig> {
  if (!isSupabaseConfigured()) {
    return { ...DEFAULT_PRICING };
  }
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('pricing_config')
      .select('star_price_usd, premium_3_usd, premium_6_usd, premium_12_usd, gram_price_usd, updated_at')
      .eq('id', 'default')
      .maybeSingle<PricingRow>();
    if (error) {
      console.error('[Orders] getPricing failed:', error.message);
      return { ...DEFAULT_PRICING };
    }
    return data ? mapPricingRow(data) : { ...DEFAULT_PRICING };
  } catch (err) {
    console.error('[Orders] getPricing error:', err);
    return { ...DEFAULT_PRICING };
  }
}

export async function updatePricing(patch: Partial<PricingConfig>): Promise<PricingConfig> {
  const supabase = getSupabaseAdmin();
  const current = await getPricing();
  const next: PricingConfig = {
    starPriceUsd: patch.starPriceUsd ?? current.starPriceUsd,
    premium3Usd: patch.premium3Usd ?? current.premium3Usd,
    premium6Usd: patch.premium6Usd ?? current.premium6Usd,
    premium12Usd: patch.premium12Usd ?? current.premium12Usd,
    gramPriceUsd: patch.gramPriceUsd ?? current.gramPriceUsd,
    updatedAt: Date.now(),
  };

  const { data, error } = await supabase
    .from('pricing_config')
    .upsert(
      {
        id: 'default',
        star_price_usd: next.starPriceUsd,
        premium_3_usd: next.premium3Usd,
        premium_6_usd: next.premium6Usd,
        premium_12_usd: next.premium12Usd,
        gram_price_usd: next.gramPriceUsd,
        updated_at: new Date(next.updatedAt).toISOString(),
      },
      { onConflict: 'id' }
    )
    .select('star_price_usd, premium_3_usd, premium_6_usd, premium_12_usd, gram_price_usd, updated_at')
    .single<PricingRow>();

  if (error) {
    console.error('[Orders] updatePricing failed:', error.message);
    throw new Error('Failed to update pricing in database.');
  }
  return mapPricingRow(data);
}

export function computeUsdAmountFromPricing(
  pricing: PricingConfig,
  product: OrderProduct,
  quantity: number
): number {
  if (product === 'stars') {
    return Number((quantity * pricing.starPriceUsd).toFixed(4));
  }
  if (quantity === 3) return Number(pricing.premium3Usd.toFixed(4));
  if (quantity === 6) return Number(pricing.premium6Usd.toFixed(4));
  return Number(pricing.premium12Usd.toFixed(4));
}

function toAtomicUnits(amountDecimalStr: string, decimals: number): bigint {
  const [wholeRaw, fracRaw = ''] = amountDecimalStr.split('.');
  const whole = wholeRaw.replace(/\D/g, '') || '0';
  const frac = fracRaw.replace(/\D/g, '').padEnd(decimals, '0').slice(0, decimals);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(frac || '0');
}

function formatUnits(units: bigint, decimals: number, displayDecimals: number): string {
  const base = 10n ** BigInt(decimals);
  const whole = units / base;
  const frac = (units % base).toString().padStart(decimals, '0');
  const sliced = frac.slice(0, displayDecimals).replace(/0+$/, '');
  return sliced ? `${whole.toString()}.${sliced}` : whole.toString();
}

export async function createStarsOrder(input: {
  buyerTgId: string;
  buyerName: string;
  buyerUsername: string;
  product: OrderProduct;
  recipient: string;
  quantity: number;
  coin: PaymentCoin;
  network: PaymentNetwork;
}): Promise<{ order?: StarsOrder; error?: string }> {
  const allowedNetworks = SUPPORTED_PAYMENT_ROUTES[input.coin];
  if (!allowedNetworks || !allowedNetworks.includes(input.network)) {
    return { error: `Unsupported payment route: ${input.coin} on ${input.network}` };
  }

  const payAddress = getReceiveAddress(input.network);
  if (!payAddress) {
    return {
      error: `Receiving wallet address for ${input.network.toUpperCase()} is not configured yet.`,
    };
  }

  const supabase = getSupabaseAdmin();

  // Authoritative backend price recalculation from live Marketapp Fragment endpoints
  const quote =
    input.product === 'stars'
      ? await fetchFragmentStarsPrice(input.quantity)
      : await fetchFragmentPremiumPrices().then((p) =>
          input.quantity === 3 ? p.months3 : input.quantity === 6 ? p.months6 : p.months12
        );

  const { coinAmount: baseCoinAmount, usdAmount } = resolveOrderCoinAmount(quote, input.coin);
  if (!Number.isFinite(baseCoinAmount) || baseCoinAmount <= 0) {
    return { error: 'Live price is currently unavailable. Please retry.' };
  }
  const lockedUsdAmount =
    usdAmount > 0
      ? usdAmount
      : quote.gramUsdRate !== null && quote.gramUsdRate > 0
        ? Number((quote.gram * quote.gramUsdRate).toFixed(4))
        : 0;
  if (!Number.isFinite(lockedUsdAmount) || lockedUsdAmount <= 0) {
    return { error: 'Live USD rate is currently unavailable. Please retry.' };
  }

  const decimals = getDecimalsForRoute(input.coin, input.network);

  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  // Fetch active unexpired orders on the same coin/network so amounts never collide
  const { data: activeRows, error: activeErr } = await supabase
    .from('stars_orders')
    .select('amount')
    .eq('status', 'awaiting_payment')
    .eq('coin', input.coin)
    .eq('network', input.network)
    .gt('expires_at', nowIso)
    .limit(500);

  if (activeErr) {
    console.error('[Orders] active amount lookup failed:', activeErr.message);
    return { error: 'Database error while creating order.' };
  }

  const activeAmounts = new Set((activeRows ?? []).map((r) => String((r as { amount: string }).amount)));

  // Round to base precision, then add unique micro-offset (fits safely in 6, 9, and 18 decimals)
  const displayDecimals = input.coin === 'GRAM' ? 4 : 6;
  const baseStr = baseCoinAmount.toFixed(input.coin === 'GRAM' ? 2 : 4);
  let baseUnits = toAtomicUnits(baseStr, decimals);

  const stepExp = Math.max(0, decimals - 4);
  const step = 10n ** BigInt(stepExp);

  let uniqueAmount = formatUnits(baseUnits, decimals, displayDecimals);
  const startOffset = BigInt(crypto.randomInt(11, 98));
  let candidateUnits = baseUnits + startOffset * step;
  for (let i = 0; i < 200; i++) {
    const candidateStr = formatUnits(candidateUnits, decimals, displayDecimals);
    if (!activeAmounts.has(candidateStr)) {
      baseUnits = candidateUnits;
      uniqueAmount = candidateStr;
      break;
    }
    candidateUnits += step;
  }

  const orderId = `AQ${now.toString(36).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const expiresAtIso = new Date(now + ORDER_TTL_MS).toISOString();

  const { data, error } = await supabase
    .from('stars_orders')
    .insert({
      order_id: orderId,
      buyer_tg_id: input.buyerTgId,
      buyer_name: input.buyerName.slice(0, 128),
      buyer_username: input.buyerUsername.replace(/^@/, '').slice(0, 64),
      product: input.product,
      recipient: `@${input.recipient.replace(/^@/, '').trim()}`,
      quantity: input.quantity,
      coin: input.coin,
      network: input.network,
      decimals,
      amount: uniqueAmount,
      amount_units: baseUnits.toString(),
      usd_amount: lockedUsdAmount,
      pay_address: payAddress,
      status: 'awaiting_payment',
      expires_at: expiresAtIso,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select('*')
    .single<OrderRow>();

  if (error || !data) {
    console.error('[Orders] createStarsOrder failed:', error?.message);
    return { error: 'Failed to save order to database.' };
  }

  return { order: mapOrderRow(data) };
}

async function expireIfNeeded(order: StarsOrder): Promise<StarsOrder> {
  if (order.status !== 'awaiting_payment' || order.expiresAt > Date.now()) {
    return order;
  }
  const supabase = getSupabaseAdmin();
  const updatedIso = new Date().toISOString();
  const { data } = await supabase
    .from('stars_orders')
    .update({ status: 'expired', updated_at: updatedIso })
    .eq('order_id', order.orderId)
    .eq('status', 'awaiting_payment')
    .select('*')
    .maybeSingle<OrderRow>();
  return data ? mapOrderRow(data) : { ...order, status: 'expired', updatedAt: Date.now() };
}

export async function getOrderById(orderId: string): Promise<StarsOrder | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('stars_orders')
    .select('*')
    .eq('order_id', orderId)
    .maybeSingle<OrderRow>();
  if (error) {
    console.error('[Orders] getOrderById failed:', error.message);
    throw new Error('Database error while fetching order.');
  }
  if (!data) return null;
  return expireIfNeeded(mapOrderRow(data));
}

export async function listOrdersForBuyer(buyerTgId: string): Promise<StarsOrder[]> {
  const supabase = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  // Lazily mark this buyer's expired awaiting_payment orders
  await supabase
    .from('stars_orders')
    .update({ status: 'expired', updated_at: nowIso })
    .eq('buyer_tg_id', buyerTgId)
    .eq('status', 'awaiting_payment')
    .lte('expires_at', nowIso);

  const { data, error } = await supabase
    .from('stars_orders')
    .select('*')
    .eq('buyer_tg_id', buyerTgId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('[Orders] listOrdersForBuyer failed:', error.message);
    throw new Error('Database error while loading orders.');
  }

  return ((data ?? []) as OrderRow[]).map(mapOrderRow);
}

export async function isTxHashUsed(network: PaymentNetwork, txHash: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const txKey = `${network}:${txHash.trim().toLowerCase()}`;
  const { data, error } = await supabase
    .from('used_tx_hashes')
    .select('tx_key')
    .eq('tx_key', txKey)
    .maybeSingle();
  if (error) {
    console.error('[Orders] isTxHashUsed failed:', error.message);
    throw new Error('Database error while verifying transaction uniqueness.');
  }
  return Boolean(data);
}

export async function markOrderPaid(
  orderId: string,
  txHash: string,
  txUrl: string
): Promise<{ ok: boolean; order?: StarsOrder; error?: string }> {
  const supabase = getSupabaseAdmin();
  const order = await getOrderById(orderId);
  if (!order) return { ok: false, error: 'Order not found.' };
  if (order.status !== 'awaiting_payment') {
    return { ok: false, error: `Order is already ${order.status.replace(/_/g, ' ')}.` };
  }

  const cleanHash = txHash.trim();
  const txKey = `${order.network}:${cleanHash.toLowerCase()}`;

  // Claim TX hash atomically using primary key uniqueness to prevent replay/double-spend
  const { error: claimErr } = await supabase.from('used_tx_hashes').insert({
    tx_key: txKey,
    order_id: orderId,
    network: order.network,
    tx_hash: cleanHash,
  });

  if (claimErr) {
    if (claimErr.code === '23505') {
      return { ok: false, error: 'This transaction hash has already been used.' };
    }
    console.error('[Orders] claim txHash failed:', claimErr.message);
    return { ok: false, error: 'Database error while recording transaction.' };
  }

  const { data, error: updateErr } = await supabase
    .from('stars_orders')
    .update({
      tx_hash: cleanHash,
      tx_url: txUrl,
      status: 'paid_pending_delivery',
      updated_at: new Date().toISOString(),
    })
    .eq('order_id', orderId)
    .eq('status', 'awaiting_payment')
    .select('*')
    .maybeSingle<OrderRow>();

  if (updateErr || !data) {
    // Release claimed hash if order status raced out of awaiting_payment
    await supabase.from('used_tx_hashes').delete().eq('tx_key', txKey).eq('order_id', orderId);
    if (updateErr) {
      console.error('[Orders] markOrderPaid update failed:', updateErr.message);
      return { ok: false, error: 'Database error while updating order.' };
    }
    return { ok: false, error: 'Order is no longer awaiting payment.' };
  }

  return { ok: true, order: mapOrderRow(data) };
}

export async function setOrderAdminMessageId(orderId: string, messageId: number): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    await supabase
      .from('stars_orders')
      .update({ admin_message_id: messageId })
      .eq('order_id', orderId);
  } catch (err) {
    console.error('[Orders] setOrderAdminMessageId error:', err);
  }
}

export async function markOrderDelivered(
  orderId: string,
  adminId: string
): Promise<{ ok: boolean; order?: StarsOrder; error?: string }> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('stars_orders')
    .update({
      status: 'delivered',
      admin_processed_by: adminId,
      updated_at: new Date().toISOString(),
    })
    .eq('order_id', orderId)
    .eq('status', 'paid_pending_delivery')
    .select('*')
    .maybeSingle<OrderRow>();

  if (error) {
    console.error('[Orders] markOrderDelivered failed:', error.message);
    return { ok: false, error: 'Database error while updating order.' };
  }
  if (!data) {
    return { ok: false, error: 'Order not found or already processed.' };
  }
  return { ok: true, order: mapOrderRow(data) };
}

export async function beginRejectOrder(
  orderId: string,
  adminId: string
): Promise<{ ok: boolean; order?: StarsOrder; error?: string }> {
  const order = await getOrderById(orderId);
  if (!order) return { ok: false, error: 'Order not found.' };
  if (order.status !== 'paid_pending_delivery') {
    return { ok: false, error: `Order already processed (${order.status}).` };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('pending_rejects').upsert(
    {
      admin_tg_id: adminId,
      order_id: orderId,
      created_at: new Date().toISOString(),
    },
    { onConflict: 'admin_tg_id' }
  );

  if (error) {
    console.error('[Orders] beginRejectOrder failed:', error.message);
    return { ok: false, error: 'Database error while starting rejection.' };
  }
  return { ok: true, order };
}

export async function consumePendingReject(adminId: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('pending_rejects')
    .delete()
    .eq('admin_tg_id', adminId)
    .select('order_id')
    .maybeSingle<{ order_id: string }>();

  if (error) {
    console.error('[Orders] consumePendingReject failed:', error.message);
    return null;
  }
  return data?.order_id ?? null;
}

export async function markOrderRejected(
  orderId: string,
  adminId: string,
  reason: string
): Promise<{ ok: boolean; order?: StarsOrder; error?: string }> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('stars_orders')
    .update({
      status: 'rejected',
      reject_reason: reason.trim().slice(0, 500) || 'Rejected by admin',
      admin_processed_by: adminId,
      updated_at: new Date().toISOString(),
    })
    .eq('order_id', orderId)
    .eq('status', 'paid_pending_delivery')
    .select('*')
    .maybeSingle<OrderRow>();

  if (error) {
    console.error('[Orders] markOrderRejected failed:', error.message);
    return { ok: false, error: 'Database error while rejecting order.' };
  }
  if (!data) {
    return { ok: false, error: 'Order not found or already processed.' };
  }
  return { ok: true, order: mapOrderRow(data) };
}
