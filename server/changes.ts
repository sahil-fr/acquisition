const CHANGES_BASE_URL = 'https://api.changes.tg';
const FRAGMENT_NFT_BASE = 'https://nft.fragment.com';

interface CacheItem<T> {
  data: T;
  expiresAt: number;
}

const jsonCache = new Map<string, CacheItem<unknown>>();
const binaryCache = new Map<string, { buf: Buffer; contentType: string; expiresAt: number }>();

const JSON_TTL_MS = 30 * 60_000; // 30 min cache for gift/model/backdrop/symbol metadata
const IMG_TTL_MS = 60 * 60_000; // 1 hour cache for images/lottie

export interface ChangesBackdrop {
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

export interface ChangesTraitItem {
  name: string;
  rarity?: number;
  rarityPermille?: number;
}

function normalizeKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pruneCache<T>(map: Map<string, { expiresAt: number } & T>, maxSize: number): void {
  if (map.size <= maxSize) return;
  const now = Date.now();
  for (const [k, v] of map.entries()) {
    if (v.expiresAt <= now) map.delete(k);
  }
  while (map.size > maxSize) {
    const first = map.keys().next().value;
    if (!first) break;
    map.delete(first);
  }
}

async function fetchChangesJson<T>(urlPath: string): Promise<T> {
  const hit = jsonCache.get(urlPath);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.data as T;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${CHANGES_BASE_URL}${urlPath}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`changes.tg returned HTTP ${res.status} for ${urlPath}`);
    }
    const data = (await res.json()) as T;
    jsonCache.set(urlPath, { data, expiresAt: Date.now() + JSON_TTL_MS });
    pruneCache(jsonCache, 250);
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchBinaryCached(
  url: string,
  allowedHosts: string[]
): Promise<{ buf: Buffer; contentType: string } | null> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !allowedHosts.includes(parsed.hostname)) {
    throw new Error('Disallowed media host');
  }

  const hit = binaryCache.get(url);
  if (hit && hit.expiresAt > Date.now()) {
    return { buf: hit.buf, contentType: hit.contentType };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    const buf = Buffer.from(arr);
    const contentType = res.headers.get('content-type') || 'application/octet-stream';
    binaryCache.set(url, { buf, contentType, expiresAt: Date.now() + IMG_TTL_MS });
    pruneCache(binaryCache, 300);
    return { buf, contentType };
  } finally {
    clearTimeout(timeout);
  }
}

export async function getChangesGiftNames(): Promise<string[]> {
  return fetchChangesJson<string[]>('/gifts');
}

/**
 * Matches a Marketapp collection name (often plural, e.g. "Party Sparklers")
 * to its canonical changes.tg gift name (often singular, e.g. "Party Sparkler").
 */
export async function resolveChangesGiftName(rawName: string): Promise<string | null> {
  const trimmed = rawName.trim();
  if (!trimmed) return null;
  const list = await getChangesGiftNames();
  const norm = normalizeKey(trimmed);

  const exact = list.find((g) => normalizeKey(g) === norm);
  if (exact) return exact;

  if (norm.endsWith('es')) {
    const singularEs = norm.slice(0, -2);
    const hitEs = list.find((g) => normalizeKey(g) === singularEs);
    if (hitEs) return hitEs;
  }
  if (norm.endsWith('s')) {
    const singularS = norm.slice(0, -1);
    const hitS = list.find((g) => normalizeKey(g) === singularS);
    if (hitS) return hitS;
  }
  if (norm.endsWith('ies')) {
    const singularY = `${norm.slice(0, -3)}y`;
    const hitY = list.find((g) => normalizeKey(g) === singularY);
    if (hitY) return hitY;
  }

  return trimmed;
}

export async function getChangesModels(rawGiftName: string): Promise<ChangesTraitItem[]> {
  const gift = await resolveChangesGiftName(rawGiftName);
  if (!gift) return [];
  return fetchChangesJson<ChangesTraitItem[]>(`/models/${encodeURIComponent(gift)}`);
}

export async function getChangesSymbols(rawGiftName: string): Promise<ChangesTraitItem[]> {
  const gift = await resolveChangesGiftName(rawGiftName);
  if (!gift) return [];
  return fetchChangesJson<ChangesTraitItem[]>(`/symbols/${encodeURIComponent(gift)}`);
}

export async function getChangesBackdrops(rawGiftName?: string): Promise<ChangesBackdrop[]> {
  if (!rawGiftName) {
    return fetchChangesJson<ChangesBackdrop[]>('/backdrops');
  }
  const gift = await resolveChangesGiftName(rawGiftName);
  if (!gift) return fetchChangesJson<ChangesBackdrop[]>('/backdrops');
  try {
    return await fetchChangesJson<ChangesBackdrop[]>(`/backdrops/${encodeURIComponent(gift)}`);
  } catch {
    return fetchChangesJson<ChangesBackdrop[]>('/backdrops');
  }
}

export async function getChangesModelImage(
  rawGiftName: string,
  modelName: string
): Promise<{ buf: Buffer; contentType: string } | null> {
  const gift = await resolveChangesGiftName(rawGiftName);
  if (!gift || !modelName.trim()) return null;
  const url = `${CHANGES_BASE_URL}/model/${encodeURIComponent(gift)}/${encodeURIComponent(modelName.trim())}.png?size=128`;
  return fetchBinaryCached(url, ['api.changes.tg']);
}

export async function getChangesSymbolImage(
  rawGiftName: string,
  symbolName: string
): Promise<{ buf: Buffer; contentType: string } | null> {
  const gift = await resolveChangesGiftName(rawGiftName);
  if (!gift || !symbolName.trim()) return null;
  const url = `${CHANGES_BASE_URL}/symbol/${encodeURIComponent(gift)}/${encodeURIComponent(symbolName.trim())}.png?size=128`;
  return fetchBinaryCached(url, ['api.changes.tg']);
}

export async function getFragmentCollectionImage(
  rawName: string
): Promise<{ buf: Buffer; contentType: string } | null> {
  const base = normalizeKey(rawName);
  if (!base) return null;

  const candidates = [base];
  if (base.endsWith('s') && base.length > 2) candidates.push(base.slice(0, -1));
  if (base.endsWith('es') && base.length > 3) candidates.push(base.slice(0, -2));
  if (base.endsWith('ies') && base.length > 4) candidates.push(`${base.slice(0, -3)}y`);

  for (const slug of candidates) {
    const url = `${FRAGMENT_NFT_BASE}/collection/${slug}.webp`;
    const res = await fetchBinaryCached(url, ['nft.fragment.com']);
    if (res) return res;
  }
  return null;
}

export async function getFragmentGiftLottie(
  slug: string
): Promise<{ buf: Buffer; contentType: string } | null> {
  const clean = slug.trim().toLowerCase();
  if (!/^[a-z0-9]+-\d+$/.test(clean)) return null;
  const url = `${FRAGMENT_NFT_BASE}/gift/${clean}.lottie.json`;
  return fetchBinaryCached(url, ['nft.fragment.com']);
}
