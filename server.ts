import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  isMarketappConfigured,
  marketappGet,
  MarketappApiError,
} from './server/marketapp.ts';
import {
  isBotTokenConfigured,
  verifyTelegramInitData,
} from './server/telegramAuth.ts';
import {
  mapCollection,
  mapGiftOnSale,
  mapGiftRent,
  mapNumberOnSale,
  mapNumberRent,
  mapUsernameOnSale,
  mapUsernameRent,
  MarketappCollection,
  MarketappCollectionAttributesResponse,
  MarketappGiftEventItem,
  MarketappNftInfoResponse,
  MarketappNftItem,
  MarketappPaginated,
  MarketappRentEventItem,
  MarketappRentItem,
  parseNanoOrDecimal,
} from './server/mappers.ts';
import {
  getChangesBackdrops,
  getChangesGiftNames,
  getChangesModelImage,
  getChangesModels,
  getChangesSymbolImage,
  getChangesSymbols,
  getFragmentCollectionImage,
  getFragmentGiftLottie,
  resolveChangesGiftName,
} from './server/changes.ts';
import {
  createStarsOrder,
  getOrderById,
  getPricing,
  getReceiveAddress,
  isTxHashUsed,
  listOrdersForBuyer,
  markOrderPaid,
  OrderProduct,
  PaymentCoin,
  PaymentNetwork,
  SUPPORTED_PAYMENT_ROUTES,
} from './server/orders.ts';
import { verifyOrderPaymentOnChain } from './server/chainVerify.ts';
import {
  handleTelegramWebhookUpdate,
  isAdminConfigured,
  registerBotWebhook,
  sendOrderNotificationToAdmin,
} from './server/telegramBot.ts';
import {
  getOrderRecipientName,
  isValidTelegramUsername,
  lookupFragmentRecipient,
  normalizeTelegramUsername,
  setOrderRecipientName,
} from './server/fragmentRecipient.ts';
import {
  DatabaseNotConfiguredError,
  isSupabaseConfigured,
} from './server/supabase.ts';
import {
  fetchFragmentPremiumPrices,
  fetchFragmentStarsPrice,
  getPriceMarkupPercent,
} from './server/fragmentPrices.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD = process.env.NODE_ENV === 'production';

function getCliArg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const prefix = `${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

const PORT =
  Number(getCliArg('--port')) ||
  (IS_PROD ? Number(process.env.PORT) || 3000 : 3000);
const HOST = getCliArg('--host') || '0.0.0.0';

// Basic TON address validation (user-friendly EQ/UQ... or raw 0:hex)
const TON_ADDRESS_RE = /^(?:[EUk0]Q[A-Za-z0-9_-]{46}|-?\d:[0-9a-fA-F]{64})$/;

function isValidTonAddress(addr: string): boolean {
  return TON_ADDRESS_RE.test(addr.trim());
}

function getPublicOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured.startsWith('https://')) {
    return configured.replace(/\/+$/, '');
  }
  const protoHeader = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
  const hostHeader = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.headers.host;
  const proto = protoHeader === 'https' || !IS_PROD ? protoHeader || req.protocol : 'https';
  if (hostHeader) {
    return `${proto}://${hostHeader}`;
  }
  return 'https://aquisition.app';
}

function clampLimit(val: unknown, fallback = 20): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(100, Math.floor(n));
}

function sendApiError(res: Response, err: unknown): void {
  if (err instanceof DatabaseNotConfiguredError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  if (err instanceof MarketappApiError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  console.error('[API Error]', err);
  res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}

async function getAllCollectionsCached(): Promise<MarketappCollection[]> {
  return marketappGet<MarketappCollection[]>('/v1/collections/');
}

async function getGiftCollectionsCached(): Promise<MarketappCollection[]> {
  return marketappGet<MarketappCollection[]>('/v1/collections/gifts/');
}

async function findCollectionAddressByKeyword(keywords: string[]): Promise<string | null> {
  const cols = await getAllCollectionsCached();
  const lowerKeys = keywords.map((k) => k.toLowerCase());
  const match = cols.find((c) => {
    const name = c.name.toLowerCase();
    return lowerKeys.every((k) => name.includes(k));
  });
  return match?.address ?? null;
}

function formatRelativeTime(unixSeconds: number): string {
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - unixSeconds);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '128kb' }));

  // Public HTTPS TON Connect manifest (must allow wallets to fetch it cross-origin)
  app.get('/tonconnect-manifest.json', (req: Request, res: Response) => {
    const origin = getPublicOrigin(req);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      url: origin,
      name: 'Acquisition',
      iconUrl: `${origin}/assets/logo.png`,
      termsOfUseUrl: origin,
      privacyPolicyUrl: origin,
    });
  });

  app.options('/tonconnect-manifest.json', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.status(204).end();
  });

  // Health & config status (never exposes secret values)
  app.get('/api/health', (_req: Request, res: Response) => {
    const feeBps = Math.max(0, Math.min(1000, Number(process.env.FEE_BPS || process.env.PLATFORM_FEE_BPS || 200) || 200));
    res.json({
      ok: true,
      config: {
        marketappTokenConfigured: isMarketappConfigured(),
        botTokenConfigured: isBotTokenConfigured(),
        adminIdConfigured: isAdminConfigured(),
        supabaseConfigured: isSupabaseConfigured(),
        feeWalletConfigured: Boolean(process.env.FEE_WALLET?.trim()),
        tonAddressConfigured: Boolean(getReceiveAddress('ton')),
        evmAddressConfigured: Boolean(getReceiveAddress('ethereum')),
        tronAddressConfigured: Boolean(getReceiveAddress('tron')),
      },
      priceMarkupPercent: getPriceMarkupPercent(),
      feeBps,
    });
  });

  // Verify Telegram Mini App initData via HMAC-SHA256 using BOT_TOKEN
  app.post('/api/auth/telegram', (req: Request, res: Response) => {
    const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
    const result = verifyTelegramInitData(initData);
    if (!isBotTokenConfigured()) {
      res.status(503).json({
        verified: false,
        error: result.reason,
        code: 'MISSING_BOT_TOKEN',
      });
      return;
    }
    if (!result.valid) {
      res.status(401).json({
        verified: false,
        error: result.reason ?? 'Invalid Telegram signature',
        code: 'INVALID_INIT_DATA',
      });
      return;
    }
    res.json({
      verified: true,
      user: result.user ?? null,
      authDate: result.authDate ?? null,
    });
  });

  // Collections (auto-imported from Marketapp API, 60s cache)
  app.get('/api/collections', async (req: Request, res: Response) => {
    try {
      const type = String(req.query.type || 'gifts');
      const search = String(req.query.search || '').trim().toLowerCase();
      const raw =
        type === 'all' ? await getAllCollectionsCached() : await getGiftCollectionsCached();
      let mapped = raw.map(mapCollection);
      if (search) {
        mapped = mapped.filter((c) => c.name.toLowerCase().includes(search));
      }
      res.json({ items: mapped, total: mapped.length });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Collection attributes (auto-imported from Marketapp API, 60s cache)
  app.get('/api/collections/:address/attributes', async (req: Request, res: Response) => {
    try {
      const address = String(req.params.address || '').trim();
      if (!isValidTonAddress(address)) {
        res.status(400).json({ error: 'Invalid collection address.', code: 'BAD_ADDRESS' });
        return;
      }
      const data = await marketappGet<MarketappCollectionAttributesResponse>(
        `/v1/collections/${encodeURIComponent(address)}/attributes/`
      );
      res.json(data);
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Gifts listings: on sale (/v1/gifts/onsale/) and/or for rent (/v1/rent/gifts/)
  app.get('/api/gifts', async (req: Request, res: Response) => {
    try {
      const mode = String(req.query.mode || 'all'); // 'onsale' | 'for_rent' | 'all'
      const limit = clampLimit(req.query.limit, 20);
      const cursor = typeof req.query.cursor === 'string' && req.query.cursor ? req.query.cursor : undefined;
      const collectionAddress =
        typeof req.query.collection_address === 'string' && isValidTonAddress(req.query.collection_address)
          ? req.query.collection_address
          : undefined;
      const collectionsList =
        typeof req.query.collections_list === 'string' && req.query.collections_list
          ? req.query.collections_list.split(',').map((s) => s.trim()).filter(isValidTonAddress)
          : undefined;
      const model = typeof req.query.model === 'string' && req.query.model ? req.query.model : undefined;
      const symbol = typeof req.query.symbol === 'string' && req.query.symbol ? req.query.symbol : undefined;
      const backdrop = typeof req.query.backdrop === 'string' && req.query.backdrop ? req.query.backdrop : undefined;
      const sortRaw = String(req.query.sort || 'recent');
      const search = String(req.query.search || '').trim().toLowerCase();
      const minPrice = typeof req.query.min_price === 'string' && req.query.min_price ? Number(req.query.min_price) : undefined;
      const maxPrice = typeof req.query.max_price === 'string' && req.query.max_price ? Number(req.query.max_price) : undefined;

      // Map to exact Marketapp sort_by enums
      const onsaleSort =
        sortRaw === 'price_asc'
          ? 'min_bid_asc'
          : sortRaw === 'price_desc'
            ? 'min_bid_desc'
            : 'recently_touch';

      const rentSort =
        sortRaw === 'rent_asc' || sortRaw === 'price_asc'
          ? 'price_per_day'
          : sortRaw === 'price_desc'
            ? 'min_price'
            : 'recently_touch';

      const colNameMap = new Map<string, string>();
      try {
        const cols = await getGiftCollectionsCached();
        for (const c of cols) colNameMap.set(c.address, c.name);
      } catch {
        // Proceed even if collection name lookup fails; main error surfaces below if token missing
      }

      if (mode === 'for_rent') {
        const rentResp = await marketappGet<MarketappPaginated<MarketappRentItem>>(
          '/v1/rent/gifts/',
          {
            cursor,
            collection_address: collectionAddress,
            model,
            symbol,
            backdrop,
            sort_by: rentSort,
            limit,
          }
        );
        let items = rentResp.items.map((item) => mapGiftRent(item, colNameMap));
        if (search) {
          items = items.filter((g) =>
            `${g.name} #${g.number} ${g.model.name} ${g.backdrop.name} ${g.symbol.name}`
              .toLowerCase()
              .includes(search)
          );
        }
        if (minPrice !== undefined && Number.isFinite(minPrice)) {
          items = items.filter((g) => g.price >= minPrice);
        }
        if (maxPrice !== undefined && Number.isFinite(maxPrice)) {
          items = items.filter((g) => g.price <= maxPrice);
        }
        res.json({
          items,
          total: items.length,
          nextCursor: rentResp.cursor,
          hasMore: Boolean(rentResp.cursor),
        });
        return;
      }

      if (mode === 'onsale') {
        const saleResp = await marketappGet<MarketappPaginated<MarketappNftItem>>(
          '/v1/gifts/onsale/',
          {
            cursor,
            collection_address: collectionsList?.length ? undefined : collectionAddress,
            collections_list: collectionsList?.length ? collectionsList : undefined,
            model,
            symbol,
            backdrop,
            sort_by: onsaleSort,
            min_price: minPrice !== undefined && Number.isFinite(minPrice) ? minPrice : undefined,
            max_price: maxPrice !== undefined && Number.isFinite(maxPrice) ? maxPrice : undefined,
            limit,
          }
        );
        let items = saleResp.items.map((item) => mapGiftOnSale(item, colNameMap));
        if (search) {
          items = items.filter((g) =>
            `${g.name} #${g.number} ${g.collectionName} ${g.model.name} ${g.backdrop.name} ${g.symbol.name}`
              .toLowerCase()
              .includes(search)
          );
        }
        res.json({
          items,
          total: items.length,
          nextCursor: saleResp.cursor,
          hasMore: Boolean(saleResp.cursor),
        });
        return;
      }

      // mode === 'all': fetch on-sale gifts and for-rent gifts in parallel.
      // If on-sale returns 402 (paid plan) we still paginate full live rentals cleanly.
      const [saleSettled, rentSettled] = await Promise.allSettled([
        marketappGet<MarketappPaginated<MarketappNftItem>>('/v1/gifts/onsale/', {
          cursor,
          collection_address: collectionsList?.length ? undefined : collectionAddress,
          collections_list: collectionsList?.length ? collectionsList : undefined,
          model,
          symbol,
          backdrop,
          sort_by: onsaleSort,
          min_price: minPrice !== undefined && Number.isFinite(minPrice) ? minPrice : undefined,
          max_price: maxPrice !== undefined && Number.isFinite(maxPrice) ? maxPrice : undefined,
          limit,
        }),
        marketappGet<MarketappPaginated<MarketappRentItem>>('/v1/rent/gifts/', {
          cursor,
          collection_address: collectionAddress,
          model,
          symbol,
          backdrop,
          sort_by: rentSort,
          limit,
        }),
      ]);

      if (saleSettled.status === 'rejected' && rentSettled.status === 'rejected') {
        throw rentSettled.reason ?? saleSettled.reason;
      }

      const saleItems =
        saleSettled.status === 'fulfilled'
          ? saleSettled.value.items.map((i) => mapGiftOnSale(i, colNameMap))
          : [];
      const rentItems =
        rentSettled.status === 'fulfilled'
          ? rentSettled.value.items.map((i) => mapGiftRent(i, colNameMap))
          : [];

      const seen = new Set<string>();
      let merged = [...saleItems, ...rentItems].filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });

      if (search) {
        merged = merged.filter((g) =>
          `${g.name} #${g.number} ${g.collectionName} ${g.model.name} ${g.backdrop.name} ${g.symbol.name}`
            .toLowerCase()
            .includes(search)
        );
      }
      if (minPrice !== undefined && Number.isFinite(minPrice)) {
        merged = merged.filter((g) => g.price >= minPrice);
      }
      if (maxPrice !== undefined && Number.isFinite(maxPrice)) {
        merged = merged.filter((g) => g.price <= maxPrice);
      }

      const nextCursor =
        saleSettled.status === 'fulfilled' && saleSettled.value.cursor
          ? saleSettled.value.cursor
          : rentSettled.status === 'fulfilled'
            ? rentSettled.value.cursor
            : null;

      res.json({
        items: merged,
        total: merged.length,
        nextCursor,
        hasMore: Boolean(nextCursor),
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Anonymous Numbers: /v1/rent/numbers/ (for_rent) or /v1/nfts/collections/{addr}/ (for_sale)
  app.get('/api/numbers', async (req: Request, res: Response) => {
    try {
      const mode = String(req.query.mode || 'for_sale');
      const limit = clampLimit(req.query.limit, 20);
      const cursor = typeof req.query.cursor === 'string' && req.query.cursor ? req.query.cursor : undefined;
      const search = String(req.query.search || '').trim().toLowerCase().replace(/\s+/g, '');
      const sortRaw = String(req.query.sort || 'price_asc');

      if (mode === 'for_rent') {
        const rentSort =
          sortRaw === 'recent'
            ? 'recently_touch'
            : sortRaw === 'price_desc'
              ? 'min_price'
              : 'price_per_day';
        const resp = await marketappGet<MarketappPaginated<MarketappRentItem>>(
          '/v1/rent/numbers/',
          { cursor, sort_by: rentSort, limit }
        );
        let items = resp.items.map(mapNumberRent);
        if (search) {
          items = items.filter((n) => n.phoneNumber.toLowerCase().replace(/\s+/g, '').includes(search));
        }
        res.json({
          items,
          total: items.length,
          nextCursor: resp.cursor,
          hasMore: Boolean(resp.cursor),
        });
        return;
      }

      const numbersColAddr = await findCollectionAddressByKeyword(['anonymous', 'number']);
      if (!numbersColAddr) {
        res.json({
          items: [],
          total: 0,
          nextCursor: null,
          hasMore: false,
          note: 'Anonymous Numbers collection address not returned by Marketapp /v1/collections/.',
        });
        return;
      }

      const saleSort = sortRaw === 'recent' ? 'recently_touch' : 'min_bid_asc';
      const resp = await marketappGet<MarketappPaginated<MarketappNftItem>>(
        `/v1/nfts/collections/${encodeURIComponent(numbersColAddr)}/`,
        { cursor, filter_by: 'onsale', sort_by: saleSort, limit }
      );
      let items = resp.items.map(mapNumberOnSale);
      if (search) {
        items = items.filter((n) => n.phoneNumber.toLowerCase().replace(/\s+/g, '').includes(search));
      }
      if (sortRaw === 'price_desc') {
        items.sort((a, b) => b.price - a.price);
      }
      res.json({
        items,
        total: items.length,
        nextCursor: resp.cursor,
        hasMore: Boolean(resp.cursor),
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Telegram Usernames: /v1/rent/usernames/ (for_rent) or /v1/nfts/collections/{addr}/ (for_sale / for_auction)
  app.get('/api/usernames', async (req: Request, res: Response) => {
    try {
      const mode = String(req.query.mode || 'for_sale');
      const limit = clampLimit(req.query.limit, 20);
      const cursor = typeof req.query.cursor === 'string' && req.query.cursor ? req.query.cursor : undefined;
      const search = String(req.query.search || '').trim().toLowerCase().replace(/^@/, '');
      const sortRaw = String(req.query.sort || 'price_asc');

      if (mode === 'for_rent') {
        const rentSort =
          sortRaw === 'recent'
            ? 'recently_touch'
            : sortRaw === 'price_desc'
              ? 'min_price'
              : 'price_per_day';
        const resp = await marketappGet<MarketappPaginated<MarketappRentItem>>(
          '/v1/rent/usernames/',
          { cursor, sort_by: rentSort, limit }
        );
        let items = resp.items.map(mapUsernameRent);
        if (search) {
          items = items.filter((u) => u.handle.toLowerCase().includes(search));
        }
        res.json({
          items,
          total: items.length,
          nextCursor: resp.cursor,
          hasMore: Boolean(resp.cursor),
        });
        return;
      }

      const usernamesColAddr = await findCollectionAddressByKeyword(['username']);
      if (!usernamesColAddr) {
        res.json({
          items: [],
          total: 0,
          nextCursor: null,
          hasMore: false,
          note: 'Telegram Usernames collection address not returned by Marketapp /v1/collections/.',
        });
        return;
      }

      const saleSort = sortRaw === 'recent' ? 'recently_touch' : 'min_bid_asc';
      const resp = await marketappGet<MarketappPaginated<MarketappNftItem>>(
        `/v1/nfts/collections/${encodeURIComponent(usernamesColAddr)}/`,
        { cursor, filter_by: 'onsale', sort_by: saleSort, limit }
      );
      let items = resp.items.map(mapUsernameOnSale);
      if (mode === 'for_auction') {
        items = items.filter((u) => u.saleType === 'for_auction');
      } else if (mode === 'for_sale') {
        items = items.filter((u) => u.saleType === 'for_sale');
      }
      if (search) {
        items = items.filter((u) => u.handle.toLowerCase().includes(search));
      }
      if (sortRaw === 'price_desc') {
        items.sort((a, b) => b.price - a.price);
      }
      res.json({
        items,
        total: items.length,
        nextCursor: resp.cursor,
        hasMore: Boolean(resp.cursor),
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Single NFT info (/v1/nfts/{nft_address}/)
  app.get('/api/items/:address', async (req: Request, res: Response) => {
    try {
      const address = String(req.params.address || '').trim();
      if (!isValidTonAddress(address)) {
        res.status(400).json({ error: 'Invalid NFT address.', code: 'BAD_ADDRESS' });
        return;
      }
      const data = await marketappGet<MarketappNftInfoResponse>(
        `/v1/nfts/${encodeURIComponent(address)}/`
      );
      res.json(data);
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Explorer live events (/v1/gifts/events/ + /v1/rent/events/)
  app.get('/api/events', async (req: Request, res: Response) => {
    try {
      const limit = clampLimit(req.query.limit, 20);
      const [giftEvents, rentEvents] = await Promise.allSettled([
        marketappGet<MarketappPaginated<MarketappGiftEventItem>>('/v1/gifts/events/', { limit }),
        marketappGet<MarketappPaginated<MarketappRentEventItem>>('/v1/rent/events/', { limit }),
      ]);

      if (giftEvents.status === 'rejected' && rentEvents.status === 'rejected') {
        throw giftEvents.reason;
      }

      const feed: Array<{
        id: string;
        eventType: 'sale' | 'rent' | 'bid' | 'deal' | 'mint';
        title: string;
        subtitle: string;
        price: number | null;
        currency: 'TON' | 'GRAM' | 'USDT';
        marketplace: 'Marketapp';
        timestampText: string;
        ts: number;
        targetItemId: string;
        accentColor: string;
      }> = [];

      if (giftEvents.status === 'fulfilled') {
        for (const ev of giftEvents.value.items) {
          const td = ev.type_data ?? {};
          const price = parseNanoOrDecimal(
            (td.price as string | undefined) ?? (td.price_nano as string | undefined),
            true
          );
          const currency =
            td.currency === 'USDT' || td.currency === 'GRAM' || td.currency === 'TON'
              ? td.currency
              : 'TON';
          feed.push({
            id: `ge-${ev.address}-${ev.ts}-${ev.type}`,
            eventType: 'sale',
            title: ev.name,
            subtitle: ev.type === 'sold' ? 'Gift sold on Marketapp' : ev.type === 'put_on_sale' ? 'Listed for sale' : 'Listing cancelled',
            price,
            currency,
            marketplace: 'Marketapp',
            timestampText: formatRelativeTime(ev.ts),
            ts: ev.ts,
            targetItemId: ev.address,
            accentColor: '#2F6BFF',
          });
        }
      }

      if (rentEvents.status === 'fulfilled') {
        for (const ev of rentEvents.value.items) {
          const td = ev.type_data ?? {};
          const price = parseNanoOrDecimal(
            (td.price_per_day as string | undefined) ?? (td.total_price as string | undefined),
            true
          );
          feed.push({
            id: `re-${ev.address}-${ev.ts}-${ev.type}`,
            eventType: 'rent',
            title: ev.name,
            subtitle: ev.type === 'rented' ? 'Rented on Marketapp' : ev.type === 'put_on_rent' ? 'Listed for rent' : 'Rental cancelled',
            price,
            currency: 'GRAM',
            marketplace: 'Marketapp',
            timestampText: formatRelativeTime(ev.ts),
            ts: ev.ts,
            targetItemId: ev.address,
            accentColor: '#10B981',
          });
        }
      }

      feed.sort((a, b) => b.ts - a.ts);
      res.json({ items: feed.slice(0, limit) });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Gift Changes API cached metadata & image proxies (https://api.changes.tg/openapi.json)
  app.get('/api/changes/gifts', async (_req: Request, res: Response) => {
    try {
      const items = await getChangesGiftNames();
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json({ items });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.get('/api/changes/backdrops', async (req: Request, res: Response) => {
    try {
      const gift = typeof req.query.gift === 'string' && req.query.gift.trim()
        ? req.query.gift.trim()
        : undefined;
      const items = await getChangesBackdrops(gift);
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json({ items });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.get('/api/changes/models/:gift', async (req: Request, res: Response) => {
    try {
      const gift = String(req.params.gift || '').trim();
      if (!gift) {
        res.status(400).json({ error: 'Missing gift name.' });
        return;
      }
      const items = await getChangesModels(gift);
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json({ items });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.get('/api/changes/symbols/:gift', async (req: Request, res: Response) => {
    try {
      const gift = String(req.params.gift || '').trim();
      if (!gift) {
        res.status(400).json({ error: 'Missing gift name.' });
        return;
      }
      const items = await getChangesSymbols(gift);
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json({ items });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.get('/api/changes/img/model/:gift/:model', async (req: Request, res: Response) => {
    try {
      const gift = String(req.params.gift || '').trim();
      const model = String(req.params.model || '').trim();
      const asset = await getChangesModelImage(gift, model);
      if (!asset) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', asset.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(asset.buf);
    } catch {
      res.status(502).end();
    }
  });

  app.get('/api/changes/img/symbol/:gift/:symbol', async (req: Request, res: Response) => {
    try {
      const gift = String(req.params.gift || '').trim();
      const symbol = String(req.params.symbol || '').trim();
      const asset = await getChangesSymbolImage(gift, symbol);
      if (!asset) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', asset.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(asset.buf);
    } catch {
      res.status(502).end();
    }
  });

  app.get('/api/media/collection/:name', async (req: Request, res: Response) => {
    try {
      const rawName = String(req.params.name || '').trim();
      const asset = await getFragmentCollectionImage(rawName);
      if (!asset) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', asset.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(asset.buf);
    } catch {
      res.status(502).end();
    }
  });

  app.get('/api/media/gift-lottie/:slug', async (req: Request, res: Response) => {
    try {
      const slug = String(req.params.slug || '').trim().toLowerCase();
      if (!/^[a-z0-9]+-\d+$/.test(slug)) {
        res.status(400).json({ error: 'Invalid gift slug.' });
        return;
      }
      const asset = await getFragmentGiftLottie(slug);
      if (!asset) {
        res.status(404).json({ error: 'Animation not found.' });
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(asset.buf);
    } catch {
      res.status(502).json({ error: 'Failed to load animation.' });
    }
  });

  // Resolve real Marketapp attributes + changes.tg backdrop colors by gift/collection name
  app.get('/api/attributes/by-gift', async (req: Request, res: Response) => {
    try {
      const rawGift = String(req.query.gift || '').trim();
      const rawAddr = String(req.query.collection_address || '').trim();
      let targetAddr = isValidTonAddress(rawAddr) ? rawAddr : '';
      let matchedColName = rawGift;

      const cols = await getGiftCollectionsCached();
      if (!targetAddr && rawGift) {
        const norm = rawGift.toLowerCase().replace(/[^a-z0-9]/g, '');
        const match = cols.find((c) => {
          const cn = c.name.toLowerCase().replace(/[^a-z0-9]/g, '');
          return cn === norm || cn === `${norm}s` || cn === `${norm}es` || cn.slice(0, -1) === norm;
        });
        if (match) {
          targetAddr = match.address;
          matchedColName = match.name;
        }
      }
      if (!targetAddr && cols[0]) {
        targetAddr = cols[0].address;
        matchedColName = cols[0].name;
      }
      if (!targetAddr) {
        res.json({ collectionAddress: '', collectionName: '', giftName: '', attributes: [], backdrops: [] });
        return;
      }

      const [attrResp, resolvedGift] = await Promise.all([
        marketappGet<MarketappCollectionAttributesResponse>(
          `/v1/collections/${encodeURIComponent(targetAddr)}/attributes/`
        ),
        resolveChangesGiftName(matchedColName),
      ]);

      const backdrops = await getChangesBackdrops(resolvedGift ?? matchedColName).catch(() => []);

      res.json({
        collectionAddress: targetAddr,
        collectionName: matchedColName,
        giftName: resolvedGift ?? matchedColName,
        attributes: attrResp.attributes ?? [],
        backdrops,
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // --- PART 2: STARS & PREMIUM MANUAL DELIVERY ---

  function buildPaymentRoutes() {
    return {
      GRAM: [{ network: 'ton', configured: Boolean(getReceiveAddress('ton')) }],
      USDT: [
        { network: 'ton', configured: Boolean(getReceiveAddress('ton')) },
        { network: 'polygon', configured: Boolean(getReceiveAddress('polygon')) },
        { network: 'ethereum', configured: Boolean(getReceiveAddress('ethereum')) },
        { network: 'bsc', configured: Boolean(getReceiveAddress('bsc')) },
        { network: 'tron', configured: Boolean(getReceiveAddress('tron')) },
      ],
      USDC: [
        { network: 'ethereum', configured: Boolean(getReceiveAddress('ethereum')) },
        { network: 'base', configured: Boolean(getReceiveAddress('base')) },
        { network: 'polygon', configured: Boolean(getReceiveAddress('polygon')) },
      ],
    };
  }

  app.get('/api/stars/pricing', (_req: Request, res: Response) => {
    res.json({
      routes: buildPaymentRoutes(),
      markupPercent: getPriceMarkupPercent(),
    });
  });

  app.get('/api/stars/quote', async (req: Request, res: Response) => {
    try {
      const product = String(req.query.product || 'stars').toLowerCase();
      if (product !== 'stars') {
        res.status(400).json({ error: 'Use /api/stars/premium-prices for Premium quotes.' });
        return;
      }
      const quantity = Math.floor(Number(req.query.quantity));
      if (!Number.isFinite(quantity) || quantity < 50 || quantity > 1_000_000) {
        res.status(400).json({ error: 'Stars quantity must be between 50 and 1,000,000.' });
        return;
      }
      const quote = await fetchFragmentStarsPrice(quantity);
      res.json({
        ...quote,
        routes: buildPaymentRoutes(),
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.get('/api/stars/premium-prices', async (_req: Request, res: Response) => {
    try {
      const prices = await fetchFragmentPremiumPrices();
      res.json({
        ...prices,
        routes: buildPaymentRoutes(),
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Per-user sliding-window rate limiter for Fragment recipient lookups (20 req / 60s)
  const RECIPIENT_RL_MAX = 20;
  const RECIPIENT_RL_WINDOW_MS = 60_000;
  const recipientRateBuckets = new Map<string, number[]>();

  function getRecipientRateLimitKey(req: Request): string {
    const headerInitData = String(req.headers['x-telegram-init-data'] || '').trim();
    if (headerInitData) {
      const authRes = verifyTelegramInitData(headerInitData);
      if (authRes.valid && authRes.user?.id) {
        return `tg:${authRes.user.id}`;
      }
    }
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0]?.trim();
    const ip = forwarded || req.socket.remoteAddress || req.ip || 'unknown';
    return `ip:${ip}`;
  }

  function checkRecipientRateLimit(req: Request): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const key = getRecipientRateLimitKey(req);
    const prev = recipientRateBuckets.get(key) ?? [];
    const active = prev.filter((ts) => now - ts < RECIPIENT_RL_WINDOW_MS);

    if (active.length >= RECIPIENT_RL_MAX) {
      recipientRateBuckets.set(key, active);
      const oldest = active[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((RECIPIENT_RL_WINDOW_MS - (now - oldest)) / 1000));
      return { allowed: false, retryAfterSec };
    }

    active.push(now);
    recipientRateBuckets.set(key, active);

    if (recipientRateBuckets.size > 1000) {
      for (const [k, list] of recipientRateBuckets.entries()) {
        const fresh = list.filter((ts) => now - ts < RECIPIENT_RL_WINDOW_MS);
        if (fresh.length === 0) recipientRateBuckets.delete(k);
        else recipientRateBuckets.set(k, fresh);
      }
    }

    return { allowed: true, retryAfterSec: 0 };
  }

  app.get('/api/stars/recipient', async (req: Request, res: Response) => {
    try {
      const rl = checkRecipientRateLimit(req);
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSec));
        res.status(429).json({
          error: 'Too many lookups. Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        });
        return;
      }

      const productRaw = String(req.query.product || 'stars').toLowerCase();
      if (productRaw !== 'stars' && productRaw !== 'premium') {
        res.status(400).json({ error: 'Invalid product type.' });
        return;
      }

      const normalized = normalizeTelegramUsername(String(req.query.username || ''));
      if (!isValidTelegramUsername(normalized)) {
        res.status(400).json({
          error: 'Enter a valid Telegram username (5–32 letters, numbers, or _).',
          code: 'INVALID_USERNAME',
        });
        return;
      }

      const recipient = await lookupFragmentRecipient(productRaw, normalized);
      res.setHeader('Cache-Control', 'private, max-age=60');
      res.json({ recipient });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  function requireVerifiedTelegramUser(req: Request, res: Response) {
    const headerInitData = String(req.headers['x-telegram-init-data'] || '').trim();
    const bodyInitData = typeof req.body?.initData === 'string' ? req.body.initData.trim() : '';
    const initData = headerInitData || bodyInitData;
    if (!initData) {
      res.status(401).json({
        error: 'Open this app inside Telegram to access your orders.',
        code: 'TELEGRAM_AUTH_REQUIRED',
      });
      return null;
    }
    const authRes = verifyTelegramInitData(initData);
    if (!authRes.valid || !authRes.user) {
      res.status(401).json({
        error: authRes.reason || 'Invalid Telegram initData.',
        code: 'TELEGRAM_AUTH_INVALID',
      });
      return null;
    }
    return authRes.user;
  }

  app.post('/api/stars/orders', async (req: Request, res: Response) => {
    try {
      const tgUser = requireVerifiedTelegramUser(req, res);
      if (!tgUser) return;

      const body = req.body ?? {};
      const buyerTgId = String(tgUser.id);
      const buyerName = [tgUser.firstName, tgUser.lastName].filter(Boolean).join(' ') || 'Telegram User';
      const buyerUsername = tgUser.username || '';

      const product = body.product === 'premium' ? 'premium' : body.product === 'stars' ? 'stars' : null;
      if (!product) {
        res.status(400).json({ error: 'Invalid product type.' });
        return;
      }

      const rawRecipient = normalizeTelegramUsername(String(body.recipient || ''));
      if (!isValidTelegramUsername(rawRecipient)) {
        res.status(400).json({ error: 'Enter a valid Telegram @username (5-32 letters, numbers, or _).' });
        return;
      }

      const quantity = Math.floor(Number(body.quantity));
      if (product === 'stars' && (!Number.isFinite(quantity) || quantity < 50 || quantity > 1_000_000)) {
        res.status(400).json({ error: 'Stars quantity must be between 50 and 1,000,000.' });
        return;
      }
      if (product === 'premium' && ![3, 6, 12].includes(quantity)) {
        res.status(400).json({ error: 'Premium duration must be 3, 6, or 12 months.' });
        return;
      }

      const coin = String(body.coin || '').toUpperCase() as PaymentCoin;
      const network = String(body.network || '').toLowerCase() as PaymentNetwork;
      if (!SUPPORTED_PAYMENT_ROUTES[coin]?.includes(network)) {
        res.status(400).json({ error: `Unsupported payment method: ${coin} on ${network}.` });
        return;
      }

      // Authoritative backend recipient check via Marketapp Fragment API before creating the order
      const verifiedRecipient = await lookupFragmentRecipient(product as OrderProduct, rawRecipient);

      const created = await createStarsOrder({
        buyerTgId,
        buyerName,
        buyerUsername,
        product: product as OrderProduct,
        recipient: verifiedRecipient.username,
        quantity,
        coin,
        network,
      });

      if (created.error || !created.order) {
        res.status(400).json({ error: created.error || 'Could not create order.' });
        return;
      }

      setOrderRecipientName(created.order.orderId, verifiedRecipient.name);
      res.status(201).json({
        order: {
          ...created.order,
          recipientName: verifiedRecipient.name,
        },
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.get('/api/stars/orders', async (req: Request, res: Response) => {
    try {
      const tgUser = requireVerifiedTelegramUser(req, res);
      if (!tgUser) return;
      const items = await listOrdersForBuyer(String(tgUser.id));
      res.json({ items });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.get('/api/stars/orders/:orderId', async (req: Request, res: Response) => {
    try {
      const tgUser = requireVerifiedTelegramUser(req, res);
      if (!tgUser) return;

      const orderId = String(req.params.orderId || '').trim();
      if (!/^[A-Za-z0-9_-]{4,64}$/.test(orderId)) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      const order = await getOrderById(orderId);
      if (!order || order.buyerTgId !== String(tgUser.id)) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.json({ order });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  app.post('/api/stars/orders/:orderId/verify-tx', async (req: Request, res: Response) => {
    try {
      const tgUser = requireVerifiedTelegramUser(req, res);
      if (!tgUser) return;

      const orderId = String(req.params.orderId || '').trim();
      const txHash = typeof req.body?.txHash === 'string' ? req.body.txHash.trim() : '';
      if (!/^[A-Za-z0-9_-]{4,64}$/.test(orderId)) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      if (!txHash || txHash.length < 16 || txHash.length > 160) {
        res.status(400).json({ error: 'Enter a valid transaction hash.' });
        return;
      }

      const order = await getOrderById(orderId);
      if (!order || order.buyerTgId !== String(tgUser.id)) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (order.status !== 'awaiting_payment') {
        res.status(400).json({ error: `Order is already ${order.status.replace(/_/g, ' ')}.` });
        return;
      }
      if (await isTxHashUsed(order.network, txHash)) {
        res.status(409).json({ error: 'This transaction hash has already been used for another order.' });
        return;
      }

      // Real on-chain verification (contract, receiver, exact amount, confirmation, timestamp)
      const verification = await verifyOrderPaymentOnChain(order, txHash);
      if (!verification.ok) {
        res.status(400).json({ error: verification.error || 'Transaction could not be verified on-chain.' });
        return;
      }

      const updated = await markOrderPaid(order.orderId, txHash, verification.txUrl || '');
      if (!updated.ok || !updated.order) {
        res.status(409).json({ error: updated.error || 'Order update failed.' });
        return;
      }

      let recipientName = getOrderRecipientName(updated.order.orderId);
      if (!recipientName) {
        recipientName = await lookupFragmentRecipient(
          updated.order.product,
          updated.order.recipient
        )
          .then((r) => r.name)
          .catch(() => '');
      }

      const notifiedAdmin = await sendOrderNotificationToAdmin(updated.order, recipientName);
      res.json({
        ok: true,
        order: recipientName ? { ...updated.order, recipientName } : updated.order,
        adminNotified: notifiedAdmin,
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Telegram Bot Webhook endpoint
  app.post('/api/bot/webhook', async (req: Request, res: Response) => {
    const expectedSecret = process.env.BOT_WEBHOOK_SECRET?.trim();
    if (expectedSecret) {
      const provided = String(req.headers['x-telegram-bot-api-secret-token'] || '');
      if (provided !== expectedSecret) {
        res.status(403).end();
        return;
      }
    }
    res.status(200).json({ ok: true });
    try {
      await handleTelegramWebhookUpdate(req.body ?? {});
    } catch (err) {
      console.error('[BotWebhook] Error:', err);
    }
  });

  app.post('/api/bot/setup-webhook', async (req: Request, res: Response) => {
    try {
      const adminId = process.env.ADMIN_ID?.trim();
      const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
      const authRes = verifyTelegramInitData(initData);
      if (!adminId || !authRes.valid || String(authRes.user?.id ?? '') !== adminId) {
        res.status(403).json({ error: 'Only ADMIN_ID can configure the bot webhook.' });
        return;
      }
      const origin = getPublicOrigin(req);
      const webhookUrl = `${origin}/api/bot/webhook`;
      const ok = await registerBotWebhook(webhookUrl, process.env.BOT_WEBHOOK_SECRET?.trim() || undefined);
      res.json({ ok, webhookUrl });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Unknown API route handler
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found', code: 'NOT_FOUND' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : undefined,
        watch: disableHmr ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const candidates = [
      path.resolve(process.cwd(), 'dist'),
      path.resolve(__dirname, '../dist'),
      path.resolve(__dirname, 'dist'),
    ];
    const distDir = candidates.find((p) => fs.existsSync(path.join(p, 'index.html')));
    if (distDir) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // Error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    sendApiError(res, err);
  });

  app.listen(PORT, HOST, () => {
    console.log(
      `[Acquisition] Server listening on http://${HOST}:${PORT} (${IS_PROD ? 'production' : 'dev'}) | ` +
        `MARKETAPP_API_TOKEN=${isMarketappConfigured() ? 'SET' : 'MISSING'} | ` +
        `BOT_TOKEN=${isBotTokenConfigured() ? 'SET' : 'MISSING'} | ` +
        `FEE_WALLET=${process.env.FEE_WALLET?.trim() ? 'SET' : 'MISSING'}`
    );
  });
}

void createServer();
