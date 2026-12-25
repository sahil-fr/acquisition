import crypto from 'crypto';

export interface VerifiedTelegramUser {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
  languageCode?: string;
  isPremium?: boolean;
}

export interface InitDataVerificationResult {
  valid: boolean;
  reason?: string;
  user?: VerifiedTelegramUser;
  authDate?: number;
}

const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60; // 24h

export function isBotTokenConfigured(): boolean {
  return Boolean(process.env.BOT_TOKEN?.trim());
}

/**
 * Verifies Telegram Mini App `initData` HMAC-SHA256 signature using BOT_TOKEN
 * according to the official Telegram Mini Apps validation specification.
 */
export function verifyTelegramInitData(initDataRaw: string): InitDataVerificationResult {
  const botToken = process.env.BOT_TOKEN?.trim();
  if (!botToken) {
    return { valid: false, reason: 'BOT_TOKEN is not configured on the server.' };
  }
  if (!initDataRaw || typeof initDataRaw !== 'string') {
    return { valid: false, reason: 'Missing initData.' };
  }

  const params = new URLSearchParams(initDataRaw);
  const hashHex = params.get('hash');
  if (!hashHex || !/^[0-9a-f]{64}$/i.test(hashHex)) {
    return { valid: false, reason: 'Invalid or missing initData hash.' };
  }

  const pairs: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  const computedHex = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const a = Buffer.from(computedHex, 'hex');
  const b = Buffer.from(hashHex, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Invalid initData signature.' };
  }

  const authDateRaw = Number(params.get('auth_date'));
  if (Number.isFinite(authDateRaw) && authDateRaw > 0) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec - authDateRaw > MAX_AUTH_AGE_SECONDS) {
      return { valid: false, reason: 'Telegram session expired. Please reopen the Mini App.' };
    }
  }

  const userJson = params.get('user');
  if (!userJson) {
    return { valid: true, authDate: Number.isFinite(authDateRaw) ? authDateRaw : undefined };
  }

  try {
    const parsed = JSON.parse(userJson) as {
      id: number;
      first_name: string;
      last_name?: string;
      username?: string;
      photo_url?: string;
      language_code?: string;
      is_premium?: boolean;
    };
    return {
      valid: true,
      authDate: Number.isFinite(authDateRaw) ? authDateRaw : undefined,
      user: {
        id: parsed.id,
        firstName: parsed.first_name,
        lastName: parsed.last_name,
        username: parsed.username,
        photoUrl: parsed.photo_url,
        languageCode: parsed.language_code,
        isPremium: parsed.is_premium,
      },
    };
  } catch {
    return { valid: false, reason: 'Malformed Telegram user payload.' };
  }
}
