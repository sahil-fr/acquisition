import { marketappPost, MarketappApiError } from './marketapp.ts';

export type FragmentRecipientProduct = 'stars' | 'premium';

export interface MarketappRecipientResponse {
  photo?: string | null;
  name?: string | null;
}

export interface FragmentRecipient {
  username: string;
  name: string;
  photo: string;
  product: FragmentRecipientProduct;
}

const RECIPIENT_CACHE_MS = 60_000;
const MAX_REMEMBERED_ORDERS = 1000;

// Lightweight in-memory map so admin delivery alerts can include the verified
// recipient display name without requiring a breaking DB schema migration.
const orderRecipientNames = new Map<string, string>();

export function setOrderRecipientName(orderId: string, name: string): void {
  const clean = name.trim();
  if (!orderId || !clean) return;
  orderRecipientNames.set(orderId, clean.slice(0, 128));
  if (orderRecipientNames.size > MAX_REMEMBERED_ORDERS) {
    const oldest = orderRecipientNames.keys().next().value;
    if (oldest) orderRecipientNames.delete(oldest);
  }
}

export function getOrderRecipientName(orderId: string): string {
  return orderRecipientNames.get(orderId) || '';
}

/**
 * Normalizes Telegram username input from:
 * - "username"
 * - "@username"
 * - "t.me/username" / "https://t.me/username" / "telegram.me/username"
 */
export function normalizeTelegramUsername(raw: string): string {
  let value = String(raw ?? '').trim();
  if (!value) return '';

  // Strip protocol + t.me / telegram.me prefix
  value = value.replace(/^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\//i, '');
  // Drop query strings, hash fragments, and trailing path segments
  value = value.split(/[/?#]/)[0]?.trim() ?? '';
  // Remove leading @ signs
  value = value.replace(/^@+/, '').trim();

  return value;
}

export function isValidTelegramUsername(username: string): boolean {
  return /^[a-zA-Z0-9_]{5,32}$/.test(username);
}

/**
 * Safely extracts an image URL or base64 data URI from Marketapp's `photo` field.
 * Fragment sometimes returns `<img src="...">` markup; we never pass raw HTML to the client.
 */
function extractSafePhotoUrl(rawPhoto: string | null | undefined): string {
  if (!rawPhoto) return '';
  let candidate = String(rawPhoto).trim();
  if (!candidate) return '';

  const imgSrcMatch = candidate.match(/<img[^>]+src\s*=\s*["']([^"']+)["']/i);
  if (imgSrcMatch?.[1]) {
    candidate = imgSrcMatch[1].trim();
  }

  // Only allow safe image URLs or raster base64 data URIs
  if (/^https:\/\//i.test(candidate)) {
    return candidate;
  }
  if (/^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(candidate)) {
    return candidate;
  }
  return '';
}

function isNotFoundMessage(message: string): boolean {
  return /no telegram user|no users? found|user not found|not found|doesn'?t exist|unknown username/i.test(
    message
  );
}

/**
 * Verifies a Telegram recipient via Marketapp's official Fragment endpoints:
 * - Stars:   POST /v1/fragment/stars/recipient/   body: { username }
 * - Premium: POST /v1/fragment/premium/recipient/ body: { username }
 *
 * Uses the server-only API token and caches responses for 60 seconds.
 */
export async function lookupFragmentRecipient(
  product: FragmentRecipientProduct,
  rawUsername: string
): Promise<FragmentRecipient> {
  const normalized = normalizeTelegramUsername(rawUsername);
  if (!isValidTelegramUsername(normalized)) {
    throw new MarketappApiError(
      'Enter a valid Telegram username (5–32 letters, numbers, or _).',
      400,
      'INVALID_USERNAME'
    );
  }

  const endpoint =
    product === 'premium'
      ? '/v1/fragment/premium/recipient/'
      : '/v1/fragment/stars/recipient/';

  try {
    const data = await marketappPost<MarketappRecipientResponse>(
      endpoint,
      { username: normalized.toLowerCase() },
      { ttlMs: RECIPIENT_CACHE_MS }
    );

    const name = String(data?.name ?? '').trim();
    const photo = extractSafePhotoUrl(data?.photo);

    if (!name && !photo) {
      throw new MarketappApiError('No Telegram user found', 404, 'RECIPIENT_NOT_FOUND');
    }

    return {
      username: normalized,
      name: name || normalized,
      photo,
      product,
    };
  } catch (err) {
    if (err instanceof MarketappApiError) {
      if (err.code === 'RECIPIENT_NOT_FOUND') {
        throw err;
      }
      if (err.status === 404 || isNotFoundMessage(err.message)) {
        throw new MarketappApiError('No Telegram user found', 404, 'RECIPIENT_NOT_FOUND');
      }
      // For Premium, preserve the exact upstream API error when a user cannot receive Premium
      if (product === 'premium' && err.status >= 400 && err.status < 500 && err.status !== 429) {
        throw new MarketappApiError(
          err.message || 'This user cannot receive Telegram Premium.',
          err.status,
          err.code || 'PREMIUM_UNAVAILABLE'
        );
      }
      throw err;
    }
    throw new MarketappApiError(
      'Could not verify Telegram recipient right now.',
      502,
      'RECIPIENT_LOOKUP_FAILED'
    );
  }
}
