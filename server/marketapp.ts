import crypto from 'crypto';

const MARKETAPP_BASE_URL = 'https://api.marketapp.org';
const CACHE_TTL_MS = 60_000;
const MAX_RETRIES = 3;

export class MarketappApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status = 502, code = 'MARKETAPP_ERROR', details?: unknown) {
    super(message);
    this.name = 'MarketappApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

function getApiToken(): string {
  const token = process.env.MARKETAPP_API_TOKEN?.trim() || '';
  if (!token) {
    throw new MarketappApiError(
      'MARKETAPP_API_TOKEN is not configured on the server. Add it in Secrets to load live Marketapp listings.',
      503,
      'MISSING_TOKEN'
    );
  }
  return token;
}

export function isMarketappConfigured(): boolean {
  return Boolean(process.env.MARKETAPP_API_TOKEN?.trim());
}

export function buildQueryString(
  params: Record<string, string | number | boolean | string[] | undefined | null>
): string {
  const usp = new URLSearchParams();
  const keys = Object.keys(params).sort();
  for (const key of keys) {
    const val = params[key];
    if (val === undefined || val === null || val === '') continue;
    if (Array.isArray(val)) {
      for (const entry of val) {
        if (entry !== '') usp.append(key, entry);
      }
    } else {
      usp.append(key, String(val));
    }
  }
  return usp.toString();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerVal: string | null, attempt: number): number {
  if (headerVal) {
    const seconds = Number(headerVal);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 5_000);
    }
  }
  return Math.min(500 * Math.pow(2, attempt), 4_000);
}

async function marketappRequest<T>(
  method: 'GET' | 'POST',
  path: string,
  options: {
    params?: Record<string, string | number | boolean | string[] | undefined | null>;
    body?: unknown;
    ttlMs?: number;
    skipCache?: boolean;
  } = {}
): Promise<T> {
  const token = getApiToken();
  const qs = options.params ? buildQueryString(options.params) : '';
  const fullPath = qs ? `${path}?${qs}` : path;
  const serializedBody =
    method === 'POST' && options.body !== undefined ? JSON.stringify(options.body) : '';
  const cacheKey = crypto
    .createHash('sha1')
    .update(`${method}:${fullPath}:${serializedBody}`)
    .digest('hex');
  const ttlMs = options.ttlMs ?? CACHE_TTL_MS;

  if (!options.skipCache) {
    const hit = cache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.data as T;
    }
    const existing = inflight.get(cacheKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const run = async (): Promise<T> => {
    const url = `${MARKETAPP_BASE_URL}${fullPath}`;
    let lastError: MarketappApiError | null = null;

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12_000);

      try {
        const headers: Record<string, string> = {
          Accept: 'application/json',
          Authorization: token,
        };
        if (method === 'POST' && serializedBody) {
          headers['Content-Type'] = 'application/json';
        }
        const res = await fetch(url, {
          method,
          headers,
          body: method === 'POST' && serializedBody ? serializedBody : undefined,
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (res.status === 429 || res.status === 502 || res.status === 503) {
          const waitMs = parseRetryAfterMs(res.headers.get('retry-after'), attempt);
          if (attempt < MAX_RETRIES - 1) {
            await sleep(waitMs);
            continue;
          }
          const bodyText = await res.text().catch(() => '');
          throw new MarketappApiError(
            res.status === 429
              ? 'Marketapp API rate limit reached. Please retry in a moment.'
              : `Marketapp API temporarily unavailable (HTTP ${res.status}).`,
            res.status,
            res.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_UNAVAILABLE',
            bodyText.slice(0, 300)
          );
        }

        if (!res.ok) {
          let detail = `Marketapp API returned HTTP ${res.status}`;
          let code = `HTTP_${res.status}`;
          try {
            const errJson = (await res.json()) as { detail?: string; code?: string };
            if (errJson?.detail) detail = String(errJson.detail);
            if (errJson?.code) code = String(errJson.code);
          } catch {
            // ignore non-JSON error body
          }
          throw new MarketappApiError(detail, res.status, code);
        }

        const data = (await res.json()) as T;
        if (!options.skipCache && ttlMs > 0) {
          cache.set(cacheKey, {
            data,
            expiresAt: Date.now() + ttlMs,
          });
          if (cache.size > 500) {
            const now = Date.now();
            for (const [k, v] of cache.entries()) {
              if (v.expiresAt <= now) cache.delete(k);
            }
            if (cache.size > 500) {
              const firstKey = cache.keys().next().value;
              if (firstKey) cache.delete(firstKey);
            }
          }
        }
        return data;
      } catch (err) {
        clearTimeout(timeout);
        if (err instanceof MarketappApiError) {
          lastError = err;
          if (err.status >= 400 && err.status < 500 && err.status !== 429) {
            throw err;
          }
        } else {
          const isAbort = err instanceof Error && err.name === 'AbortError';
          lastError = new MarketappApiError(
            isAbort
              ? 'Marketapp API request timed out.'
              : 'Network error contacting Marketapp API.',
            504,
            isAbort ? 'TIMEOUT' : 'NETWORK_ERROR'
          );
        }

        if (attempt < MAX_RETRIES - 1) {
          await sleep(parseRetryAfterMs(null, attempt));
          continue;
        }
      }
    }

    throw (
      lastError ??
      new MarketappApiError('Failed to reach Marketapp API.', 502, 'UPSTREAM_FAILED')
    );
  };

  const promise = run().finally(() => {
    inflight.delete(cacheKey);
  });

  if (!options.skipCache) {
    inflight.set(cacheKey, promise);
  }

  return promise;
}

/**
 * Fetches a Marketapp API GET endpoint with:
 * - Server-only `Authorization: <token>` header (no Bearer prefix per ApiTokenAuth)
 * - 60s in-memory TTL cache + in-flight deduplication
 * - Automatic retry on HTTP 429 / transient 502 / 503 with exponential backoff
 */
export async function marketappGet<T>(
  path: string,
  params: Record<string, string | number | boolean | string[] | undefined | null> = {},
  options: { ttlMs?: number; skipCache?: boolean } = {}
): Promise<T> {
  return marketappRequest<T>('GET', path, {
    params,
    ttlMs: options.ttlMs,
    skipCache: options.skipCache,
  });
}

/**
 * Calls a Marketapp API POST endpoint (e.g. Fragment Stars/Premium price endpoints)
 * with server-only token auth, 60s cache, in-flight deduplication, and backoff retries.
 */
export async function marketappPost<T>(
  path: string,
  body?: unknown,
  options: { ttlMs?: number; skipCache?: boolean } = {}
): Promise<T> {
  return marketappRequest<T>('POST', path, {
    body,
    ttlMs: options.ttlMs,
    skipCache: options.skipCache,
  });
}
