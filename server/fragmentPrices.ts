import { marketappPost, MarketappApiError } from './marketapp.ts';

export interface MarketappPriceResponse {
  ton: number;
  gram: number;
  usd?: number | null;
}

export interface MarketappPremiumPriceResponse {
  months3: MarketappPriceResponse;
  months6: MarketappPriceResponse;
  months12: MarketappPriceResponse;
}

export interface LivePriceQuote {
  gram: number;
  ton: number;
  usd: number | null;
  rawGram: number;
  rawUsd: number | null;
  gramUsdRate: number | null;
  markupPercent: number;
  fetchedAt: number;
}

export interface LivePremiumPrices {
  months3: LivePriceQuote;
  months6: LivePriceQuote;
  months12: LivePriceQuote;
  gramUsdRate: number | null;
  markupPercent: number;
  fetchedAt: number;
}

const FRAGMENT_PRICE_CACHE_MS = 60_000;

export function getPriceMarkupPercent(): number {
  const raw = process.env.PRICE_MARKUP_PERCENT?.trim();
  if (!raw) return 0;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(500, num);
}

function getMarkupMultiplier(markupPercent: number): number {
  return 1 + markupPercent / 100;
}

function extractGramAmount(res: MarketappPriceResponse): number {
  const gram = Number(res?.gram ?? res?.ton);
  if (!Number.isFinite(gram) || gram <= 0) {
    throw new MarketappApiError(
      'Marketapp returned an invalid GRAM price.',
      502,
      'INVALID_PRICE_RESPONSE'
    );
  }
  return gram;
}

function extractUsdAmount(res: MarketappPriceResponse): number | null {
  if (res?.usd === null || res?.usd === undefined) return null;
  const usd = Number(res.usd);
  if (!Number.isFinite(usd) || usd <= 0) return null;
  return usd;
}

function deriveRate(gram: number, usd: number | null): number | null {
  if (usd === null || !Number.isFinite(usd) || usd <= 0 || gram <= 0) {
    return null;
  }
  return usd / gram;
}

function applyMarkup(
  raw: MarketappPriceResponse,
  markupPercent: number,
  fallbackRate: number | null,
  fetchedAt: number
): LivePriceQuote {
  const rawGram = extractGramAmount(raw);
  const rawUsd = extractUsdAmount(raw);
  const gramUsdRate = deriveRate(rawGram, rawUsd) ?? fallbackRate;
  const multiplier = getMarkupMultiplier(markupPercent);

  const gram = Number((rawGram * multiplier).toFixed(6));
  const usdBase = rawUsd !== null ? rawUsd : gramUsdRate !== null ? rawGram * gramUsdRate : null;
  const usd = usdBase !== null ? Number((usdBase * multiplier).toFixed(4)) : null;

  return {
    gram,
    ton: gram,
    usd,
    rawGram,
    rawUsd,
    gramUsdRate,
    markupPercent,
    fetchedAt,
  };
}

/**
 * Fetches live Telegram Premium pricing from Marketapp:
 * POST /v1/fragment/premium/price/ (cached 60s, server-only).
 */
export async function fetchFragmentPremiumPrices(): Promise<LivePremiumPrices> {
  const data = await marketappPost<MarketappPremiumPriceResponse>(
    '/v1/fragment/premium/price/',
    undefined,
    { ttlMs: FRAGMENT_PRICE_CACHE_MS }
  );

  if (!data?.months3 || !data?.months6 || !data?.months12) {
    throw new MarketappApiError(
      'Marketapp returned incomplete Premium pricing.',
      502,
      'INVALID_PRICE_RESPONSE'
    );
  }

  const fetchedAt = Date.now();
  const markupPercent = getPriceMarkupPercent();

  const sharedRate =
    deriveRate(extractGramAmount(data.months12), extractUsdAmount(data.months12)) ??
    deriveRate(extractGramAmount(data.months6), extractUsdAmount(data.months6)) ??
    deriveRate(extractGramAmount(data.months3), extractUsdAmount(data.months3));

  return {
    months3: applyMarkup(data.months3, markupPercent, sharedRate, fetchedAt),
    months6: applyMarkup(data.months6, markupPercent, sharedRate, fetchedAt),
    months12: applyMarkup(data.months12, markupPercent, sharedRate, fetchedAt),
    gramUsdRate: sharedRate,
    markupPercent,
    fetchedAt,
  };
}

/**
 * Fetches live Telegram Stars pricing from Marketapp:
 * POST /v1/fragment/stars/price/ with { quantity: 50..1,000,000 } (cached 60s, server-only).
 */
export async function fetchFragmentStarsPrice(
  quantity: number
): Promise<LivePriceQuote & { quantity: number }> {
  const qty = Math.floor(Number(quantity));
  if (!Number.isFinite(qty) || qty < 50 || qty > 1_000_000) {
    throw new MarketappApiError(
      'Stars quantity must be an integer between 50 and 1,000,000.',
      400,
      'INVALID_QUANTITY'
    );
  }

  const data = await marketappPost<MarketappPriceResponse>(
    '/v1/fragment/stars/price/',
    { quantity: qty },
    { ttlMs: FRAGMENT_PRICE_CACHE_MS }
  );

  const fetchedAt = Date.now();
  const markupPercent = getPriceMarkupPercent();
  const rawGram = extractGramAmount(data);
  const rawUsd = extractUsdAmount(data);
  let fallbackRate: number | null = deriveRate(rawGram, rawUsd);

  // If the Stars response omitted USD, derive the live GRAM/USD rate from Marketapp Premium pricing (never hardcoded)
  if (fallbackRate === null) {
    try {
      const prem = await fetchFragmentPremiumPrices();
      fallbackRate = prem.gramUsdRate;
    } catch {
      fallbackRate = null;
    }
  }

  const quote = applyMarkup(data, markupPercent, fallbackRate, fetchedAt);
  return {
    quantity: qty,
    ...quote,
  };
}

/**
 * Converts a live quote to the selected coin using Marketapp's live GRAM/USD rate.
 * Throws if USDT/USDC conversion is requested without a live USD rate.
 */
export function resolveOrderCoinAmount(
  quote: LivePriceQuote,
  coin: 'GRAM' | 'USDT' | 'USDC'
): { coinAmount: number; usdAmount: number } {
  if (coin === 'GRAM') {
    if (!Number.isFinite(quote.gram) || quote.gram <= 0) {
      throw new MarketappApiError('Live GRAM price is unavailable.', 503, 'RATE_UNAVAILABLE');
    }
    const usdAmount =
      quote.usd !== null && quote.usd > 0
        ? quote.usd
        : quote.gramUsdRate !== null && quote.gramUsdRate > 0
          ? Number((quote.gram * quote.gramUsdRate).toFixed(4))
          : 0;
    return { coinAmount: quote.gram, usdAmount };
  }

  // USDT or USDC converted strictly from the live GRAM/USD rate
  if (quote.gramUsdRate === null || !Number.isFinite(quote.gramUsdRate) || quote.gramUsdRate <= 0) {
    throw new MarketappApiError(
      `Live GRAM/USD rate is unavailable to convert ${coin}. Please retry shortly.`,
      503,
      'RATE_UNAVAILABLE'
    );
  }
  const usdAmount = Number((quote.gram * quote.gramUsdRate).toFixed(4));
  if (!Number.isFinite(usdAmount) || usdAmount <= 0) {
    throw new MarketappApiError('Calculated payment amount is invalid.', 502, 'INVALID_PRICE_RESPONSE');
  }
  return { coinAmount: usdAmount, usdAmount };
}
