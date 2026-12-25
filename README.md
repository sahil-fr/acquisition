# Aquisition — Telegram Mini App Marketplace

Aquisition is a mobile-first Telegram Mini App marketplace for **buying and renting Telegram Gifts, Usernames, and Anonymous Numbers (+888)** on the TON blockchain, featuring a dark theme (`#121212`), `#2F6BFF` accent, transparent 2% platform fee breakdown, animated Lottie/TGS gift rendering, and TON Connect integration.

## Folder Structure

```
├── public/
│   ├── assets/
│   │   ├── logo.png              # Aquisition brand logo (header)
│   │   └── bot-pfp.jpg           # Bot profile picture (splash loading screen)
│   └── tonconnect-manifest.json  # TON Connect dApp manifest
├── src/
│   ├── components/
│   │   ├── AppHeader.tsx         # Back button, logo + Aquisition, menu, wallet connect
│   │   ├── AttributeSheet.tsx    # Backdrop, Symbol, Model multi-select filter sheets
│   │   ├── BottomNav.tsx         # Market, Stars, Explorer, Cart, My Items
│   │   ├── BundlesTab.tsx        # Curated multi-gift bundles
│   │   ├── CartScreen.tsx        # Cart items + 2% fee checkout breakdown
│   │   ├── CheckoutModal.tsx     # TON Connect transaction + 2% fee split summary
│   │   ├── CollectionsSheet.tsx  # Collections filter with 24h volume & % change
│   │   ├── CurrencyIcon.tsx      # TON / GRAM / USDT icons & symbol SVG glyphs
│   │   ├── DealsTab.tsx          # P2P escrow deal builder (Your offer / You get 0/99)
│   │   ├── EmptyMascot.tsx       # Empty state illustration & actions
│   │   ├── ErrorBoundary.tsx     # React error boundary with recovery
│   │   ├── ExplorerScreen.tsx    # Live activity feed & trending collections
│   │   ├── FiltersSheet.tsx      # Sale Type, Gift Type, Marketplace, Coins, Attributes
│   │   ├── GiftArtwork.tsx       # Radial backdrop, symbol pattern overlay, viewport Lottie
│   │   ├── GiftCard.tsx          # 2-col grid / list gift card with badges & actions
│   │   ├── GiftsTab.tsx          # Add Gift CTA, infinite scroll, multi-select
│   │   ├── ItemDetailPage.tsx    # Marketapp-style detail page with rent day-stepper
│   │   ├── LoadingScreen.tsx     # 120px bot pfp splash with glow, ring & preload
│   │   ├── MakeOfferModal.tsx    # GRAM/USDT offer modal with 2% fee params
│   │   ├── MarketScreen.tsx      # Top 6 marketplace tabs
│   │   ├── MarketToolbar.tsx     # Search, sort, select-mode, grid/list, filter triggers
│   │   ├── MyItemsScreen.tsx     # Profile header, TON/Gems balance, owned/rented items
│   │   ├── NumbersTab.tsx        # Anonymous +888 numbers (For Sale / For Rent + Instant Sell)
│   │   ├── StarsScreen.tsx       # Telegram Stars & Telegram Premium purchase flow
│   │   ├── StickersTab.tsx       # Collectible animated stickers
│   │   ├── ToastContainer.tsx    # Non-blocking toast notifications
│   │   ├── UsernamesTab.tsx      # Usernames (For Auction / For Sale / For Rent)
│   │   ├── UtilitySheets.tsx     # Add Gift, Instant Sell, and Header Menu sheets
│   │   └── WalletConnectModal.tsx# Fragment-style wallet selector + TON Connect UI
│   ├── data/
│   │   ├── DataProvider.ts       # Typed DataProvider interface + Phase 1 MockDataProvider
│   │   └── mockDatabase.ts       # Catalog data for Gifts, Numbers, Usernames, Collections
│   ├── store/
│   │   └── useAppStore.ts        # Zustand store for navigation, cart, filters, wallet, deals
│   ├── types/
│   │   └── marketplace.ts        # Strict TypeScript interfaces
│   ├── utils/
│   │   ├── fees.ts               # 2% platform fee & network gas breakdown calculator
│   │   ├── lottieTemplates.ts    # Cached Lottie animation factory & concurrency limiter
│   │   └── telegram.ts           # Telegram WebApp SDK theme, haptics & BackButton bridge
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── .env.example
├── index.html
├── metadata.json
├── package.json
└── vite.config.ts
```

## Running Phase 1 Locally

```bash
npm install
npm run dev
```

Build & typecheck:

```bash
npm run lint
npm run build
```

## BotFather Mini App Setup

1. Open `@BotFather` in Telegram and run `/newbot` (or select your existing bot via `/mybots`).
2. Set the bot profile picture using `public/assets/bot-pfp.jpg`.
3. Configure the Mini App / Menu Button:
   - Run `/newapp` or go to **Bot Settings → Menu Button → Configure Menu Button**.
   - Provide your deployed **HTTPS URL** (e.g. `https://app.aquisition.app`).
   - Add a short app name (`Aquisition`) and description.
4. Set the **Main Mini App** URL via `/setmenubutton` or BotFather Mini App settings so tapping the bot opens Aquisition fullscreen.

## HTTPS Deployment

Telegram Mini Apps require valid HTTPS:

1. Build the production bundle: `npm run build` (outputs to `dist/`).
2. Deploy `dist/` to Vercel, Cloudflare Pages, Netlify, or Cloud Run behind TLS (`https://`).
3. Ensure `public/tonconnect-manifest.json` is reachable at `https://<your-domain>/tonconnect-manifest.json` with `Access-Control-Allow-Origin: *` headers so Tonkeeper and Telegram Wallet can read the manifest.

## Phase 2 Architecture Notes

- Replace `MockDataProvider` in `src/data/DataProvider.ts` with `ApiDataProvider` calling your Node.js + Fastify + Prisma + Redis + BullMQ backend aggregating Getgems, Marketapp, Fragment, and TonAPI.
- Compute all purchase, rental, and **2% `FEE_WALLET`** split payloads server-side before returning the BOC transaction message to `@tonconnect/ui-react`.
