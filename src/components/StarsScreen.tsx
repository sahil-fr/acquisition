import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTonConnectUI, useTonWallet } from '@tonconnect/ui-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  createStarsOrderApi,
  fetchLivePremiumPrices,
  fetchLiveStarsQuote,
  fetchStarsPricing,
  isValidTelegramUsername,
  lookupRecipientApi,
  normalizeTelegramUsername,
  RecipientLookupDTO,
  requestTelegramWriteAccess,
  StarsOrderDTO,
  verifyOrderTxApi,
} from '../services/ordersStore';
import { shortenAddress } from '../utils/fees';
import { hapticImpact, hapticSelection } from '../utils/telegram';
import { ChainNetworkId, CurrencyIcon, NetworkIcon } from './CurrencyIcon';
import { TelegramStarIcon } from './TelegramStarIcon';

const TG_AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #FF885E 0%, #FF516A 100%)',
  'linear-gradient(135deg, #FFCD6A 0%, #FFA85C 100%)',
  'linear-gradient(135deg, #82B1FF 0%, #665FFF 100%)',
  'linear-gradient(135deg, #A0DE7E 0%, #54CB68 100%)',
  'linear-gradient(135deg, #53EDD6 0%, #28C9B7 100%)',
  'linear-gradient(135deg, #72D5FD 0%, #2A9EF1 100%)',
  'linear-gradient(135deg, #E0A2F3 0%, #D669ED 100%)',
];

function getRecipientGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return TG_AVATAR_GRADIENTS[hash % TG_AVATAR_GRADIENTS.length];
}

function getRecipientFirstName(name: string, username: string): string {
  const trimmed = name.trim();
  if (!trimmed) return username;
  return trimmed.split(/\s+/)[0] || trimmed;
}

function getRecipientInitial(name: string, username: string): string {
  const source = (name.trim() || username.trim() || '?');
  const first = Array.from(source)[0] || '?';
  return first.toUpperCase();
}

interface PaymentOption {
  id: string;
  coin: 'GRAM' | 'USDT' | 'USDC';
  network: ChainNetworkId;
  networkLabel: string;
  viaTonConnect: boolean;
  warning: string;
}

const PAYMENT_OPTIONS: PaymentOption[] = [
  {
    id: 'GRAM:ton',
    coin: 'GRAM',
    network: 'ton',
    networkLabel: 'TON Network',
    viaTonConnect: true,
    warning: 'Send GRAM strictly on the TON network.',
  },
  {
    id: 'USDT:ton',
    coin: 'USDT',
    network: 'ton',
    networkLabel: 'TON Network',
    viaTonConnect: true,
    warning: 'Send USDT strictly on the TON network.',
  },
  {
    id: 'USDT:polygon',
    coin: 'USDT',
    network: 'polygon',
    networkLabel: 'Polygon',
    viaTonConnect: false,
    warning: 'Send ONLY USDT on Polygon (PoS). Sending on another network will lose funds.',
  },
  {
    id: 'USDT:ethereum',
    coin: 'USDT',
    network: 'ethereum',
    networkLabel: 'Ethereum',
    viaTonConnect: false,
    warning: 'Send ONLY ERC-20 USDT on Ethereum Mainnet.',
  },
  {
    id: 'USDT:bsc',
    coin: 'USDT',
    network: 'bsc',
    networkLabel: 'BNB Smart Chain',
    viaTonConnect: false,
    warning: 'Send ONLY BEP-20 USDT on BSC (18 decimals). Do not use other chains.',
  },
  {
    id: 'USDT:tron',
    coin: 'USDT',
    network: 'tron',
    networkLabel: 'TRON (TRC-20)',
    viaTonConnect: false,
    warning: 'Send ONLY TRC-20 USDT on the TRON network.',
  },
  {
    id: 'USDC:ethereum',
    coin: 'USDC',
    network: 'ethereum',
    networkLabel: 'Ethereum',
    viaTonConnect: false,
    warning: 'Send ONLY ERC-20 USDC on Ethereum Mainnet.',
  },
  {
    id: 'USDC:base',
    coin: 'USDC',
    network: 'base',
    networkLabel: 'Base',
    viaTonConnect: false,
    warning: 'Send ONLY native USDC on the Base network.',
  },
  {
    id: 'USDC:polygon',
    coin: 'USDC',
    network: 'polygon',
    networkLabel: 'Polygon',
    viaTonConnect: false,
    warning: 'Send ONLY native USDC on Polygon (PoS).',
  },
];

const QUICK_STARS = [50, 100, 500, 1000, 5000];

export const StarsScreen: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const setBottomTab = useAppStore((s) => s.setBottomTab);
  const queryClient = useQueryClient();
  const [tonConnectUI] = useTonConnectUI();
  const tonWallet = useTonWallet();

  const [subTab, setSubTab] = useState<'stars' | 'premium'>('stars');
  const [recipient, setRecipient] = useState('');
  const [confirmedRecipient, setConfirmedRecipient] = useState<RecipientLookupDTO | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const recipientInputRef = useRef<HTMLInputElement | null>(null);
  const lookupSeqRef = useRef(0);
  const lookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lookupAbortRef = useRef<AbortController | null>(null);

  const [starsQty, setStarsQty] = useState('500');
  const [premiumMonths, setPremiumMonths] = useState<3 | 6 | 12>(12);
  const [selectedPayId, setSelectedPayId] = useState<string>('GRAM:ton');
  const [creating, setCreating] = useState(false);

  // Active order checkout state
  const [activeOrder, setActiveOrder] = useState<StarsOrderDTO | null>(null);
  const [txHashInput, setTxHashInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [payingTon, setPayingTon] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleanRecipient = normalizeTelegramUsername(recipient);
  const recipientValid = isValidTelegramUsername(cleanRecipient);
  const isRecipientConfirmed = Boolean(
    confirmedRecipient &&
      confirmedRecipient.product === subTab &&
      confirmedRecipient.username.toLowerCase() === cleanRecipient.toLowerCase()
  );
  const parsedStars = Math.floor(Number(starsQty) || 0);
  const starsQtyValid = parsedStars >= 50 && parsedStars <= 1_000_000;

  const { data: routesData } = useQuery({
    queryKey: ['stars-pricing'],
    queryFn: fetchStarsPricing,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });

  const {
    data: starsQuote,
    isLoading: starsQuoteLoading,
    isFetching: starsQuoteFetching,
    isError: starsQuoteError,
    error: starsQuoteErrorObj,
    refetch: refetchStarsQuote,
  } = useQuery({
    queryKey: ['stars-quote', parsedStars],
    queryFn: () => fetchLiveStarsQuote(parsedStars),
    enabled: subTab === 'stars' && starsQtyValid,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: 1,
  });

  const {
    data: premiumPrices,
    isLoading: premiumLoading,
    isFetching: premiumFetching,
    isError: premiumError,
    error: premiumErrorObj,
    refetch: refetchPremiumPrices,
  } = useQuery({
    queryKey: ['premium-prices'],
    queryFn: fetchLivePremiumPrices,
    enabled: subTab === 'premium',
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: 1,
  });

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
      if (lookupAbortRef.current) lookupAbortRef.current.abort();
    };
  }, []);

  // Debounced (500ms) Fragment recipient lookup for both Stars and Premium
  useEffect(() => {
    if (lookupTimerRef.current) {
      clearTimeout(lookupTimerRef.current);
      lookupTimerRef.current = null;
    }
    if (lookupAbortRef.current) {
      lookupAbortRef.current.abort();
      lookupAbortRef.current = null;
    }

    const seq = ++lookupSeqRef.current;

    if (!cleanRecipient) {
      setConfirmedRecipient(null);
      setLookupLoading(false);
      setLookupError(null);
      setAvatarFailed(false);
      return;
    }

    // If already confirmed for this exact tab & username, keep the card displayed
    if (
      confirmedRecipient &&
      confirmedRecipient.product === subTab &&
      confirmedRecipient.username.toLowerCase() === cleanRecipient.toLowerCase()
    ) {
      setLookupLoading(false);
      setLookupError(null);
      return;
    }

    // Invalidate previous confirmation when input or tab changes
    if (confirmedRecipient) {
      setConfirmedRecipient(null);
      setAvatarFailed(false);
    }

    if (!recipientValid) {
      setLookupLoading(false);
      setLookupError(null);
      return;
    }

    setLookupLoading(true);
    setLookupError(null);

    lookupTimerRef.current = setTimeout(() => {
      const controller = new AbortController();
      lookupAbortRef.current = controller;

      lookupRecipientApi(subTab, cleanRecipient, controller.signal)
        .then((found) => {
          if (seq !== lookupSeqRef.current || controller.signal.aborted) return;
          setConfirmedRecipient(found);
          setAvatarFailed(false);
          setLookupError(null);
          setLookupLoading(false);
        })
        .catch((err) => {
          if (seq !== lookupSeqRef.current || controller.signal.aborted) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setConfirmedRecipient(null);
          setLookupError(
            err instanceof Error ? err.message : 'No Telegram user found'
          );
          setLookupLoading(false);
        });
    }, 500);

    return () => {
      if (lookupTimerRef.current) {
        clearTimeout(lookupTimerRef.current);
        lookupTimerRef.current = null;
      }
      if (lookupAbortRef.current) {
        lookupAbortRef.current.abort();
        lookupAbortRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanRecipient, recipientValid, subTab]);

  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'awaiting_payment') {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.floor((activeOrder.expiresAt - Date.now()) / 1000));
      setRemainingSec(left);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeOrder]);

  const selectedOption =
    PAYMENT_OPTIONS.find((o) => o.id === selectedPayId) ?? PAYMENT_OPTIONS[0];

  const activeRoutes =
    (subTab === 'stars' ? starsQuote?.routes : premiumPrices?.routes) ?? routesData?.routes;

  const routeConfigured = useMemo(() => {
    if (!activeRoutes) return true;
    const list = activeRoutes[selectedOption.coin] ?? [];
    const hit = list.find((r) => r.network === selectedOption.network);
    return hit ? hit.configured : false;
  }, [activeRoutes, selectedOption]);

  const activeQuote =
    subTab === 'stars'
      ? starsQtyValid
        ? starsQuote ?? null
        : null
      : premiumPrices
        ? premiumMonths === 3
          ? premiumPrices.months3
          : premiumMonths === 6
            ? premiumPrices.months6
            : premiumPrices.months12
        : null;

  const quoteLoading = subTab === 'stars' ? starsQuoteLoading : premiumLoading;
  const quoteFetching = subTab === 'stars' ? starsQuoteFetching : premiumFetching;
  const quoteError = subTab === 'stars' ? starsQuoteError : premiumError;
  const quoteErrorMessage =
    subTab === 'stars'
      ? starsQuoteErrorObj instanceof Error
        ? starsQuoteErrorObj.message
        : 'Could not load live Stars rate.'
      : premiumErrorObj instanceof Error
        ? premiumErrorObj.message
        : 'Could not load live Premium rates.';

  const gramTotal = activeQuote ? activeQuote.gram : null;
  const usdTotal =
    activeQuote && activeQuote.usd !== null && Number.isFinite(activeQuote.usd)
      ? activeQuote.usd
      : activeQuote && activeQuote.gramUsdRate !== null && activeQuote.gramUsdRate > 0
        ? activeQuote.gram * activeQuote.gramUsdRate
        : null;

  const needsUsdRate = selectedOption.coin === 'USDT' || selectedOption.coin === 'USDC';
  const missingUsdRateForStablecoin = Boolean(
    activeQuote && needsUsdRate && (activeQuote.gramUsdRate === null || activeQuote.gramUsdRate <= 0)
  );

  const estCoinAmount =
    activeQuote === null
      ? null
      : selectedOption.coin === 'GRAM'
        ? activeQuote.gram
        : activeQuote.gramUsdRate !== null && activeQuote.gramUsdRate > 0
          ? activeQuote.gram * activeQuote.gramUsdRate
          : null;

  const canSubmit =
    isRecipientConfirmed &&
    !lookupLoading &&
    (subTab === 'stars' ? starsQtyValid : true) &&
    Boolean(activeQuote) &&
    !quoteLoading &&
    !quoteError &&
    !missingUsdRateForStablecoin &&
    routeConfigured &&
    !creating;

  const copyWithTick = (key: string, value: string, label: string) => {
    hapticImpact('light');
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedKey(key);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1800);
    pushToast(`${label} copied`, 'success');
  };

  const handleCreateOrder = async () => {
    if (!canSubmit) return;
    hapticImpact('medium');
    setCreating(true);
    try {
      // Request Telegram write access before ordering so bot can DM delivery updates
      await requestTelegramWriteAccess();

      const order = await createStarsOrderApi({
        product: subTab,
        recipient: confirmedRecipient ? confirmedRecipient.username : cleanRecipient,
        quantity: subTab === 'stars' ? parsedStars : premiumMonths,
        coin: selectedOption.coin,
        network: selectedOption.network,
      });

      setActiveOrder(order);
      setTxHashInput('');
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      pushToast(`Order ${order.orderId} created`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not create order', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handlePayWithTonConnect = async () => {
    if (!activeOrder) return;
    if (!tonWallet) {
      void tonConnectUI.openModal();
      return;
    }
    setPayingTon(true);
    hapticImpact('medium');
    try {
      if (activeOrder.coin === 'GRAM') {
        const res = await tonConnectUI.sendTransaction({
          validUntil: Math.floor(activeOrder.expiresAt / 1000),
          messages: [
            {
              address: activeOrder.payAddress,
              amount: activeOrder.amountUnits,
            },
          ],
        });
        pushToast('Transaction sent! Paste TX hash below to verify on-chain.', 'success');
        if (res?.boc) {
          setTxHashInput(res.boc.slice(0, 64));
        }
      } else {
        pushToast(
          `Send exactly ${activeOrder.amount} USDT-TON to the address below, then verify TX hash.`,
          'info'
        );
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Wallet transaction cancelled', 'error');
    } finally {
      setPayingTon(false);
    }
  };

  const handleVerifyTx = async () => {
    if (!activeOrder || !txHashInput.trim()) return;
    setVerifying(true);
    hapticImpact('medium');
    try {
      const result = await verifyOrderTxApi(activeOrder.orderId, txHashInput.trim());
      setActiveOrder(result.order);
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      pushToast('Payment verified on-chain! Admin notified.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Verification failed', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // --- Active Order Checkout View ---
  if (activeOrder) {
    const option =
      PAYMENT_OPTIONS.find(
        (p) => p.coin === activeOrder.coin && p.network === activeOrder.network
      ) ?? PAYMENT_OPTIONS[0];
    const isPaid = activeOrder.status === 'paid_pending_delivery' || activeOrder.status === 'delivered';
    const isExpired = activeOrder.status === 'expired' || (activeOrder.status === 'awaiting_payment' && remainingSec <= 0);

    return (
      <div className="space-y-4 pb-10">
        <button
          type="button"
          onClick={() => setActiveOrder(null)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#8E8E93] hover:text-white"
        >
          <ArrowLeft size={16} />
          <span>Back to {activeOrder.product === 'stars' ? 'Stars' : 'Premium'}</span>
        </button>

        <div className="rounded-3xl bg-[#1A1C22] border border-white/10 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-[#8E8E93]">Order ID</div>
              <div className="text-lg font-bold text-white tabular-nums">
                {activeOrder.orderId}
              </div>
              <div className="text-xs text-[#8E8E93] mt-0.5 flex items-center gap-1.5 flex-wrap">
                {activeOrder.product === 'stars' && <TelegramStarIcon size={14} />}
                <span>
                  {activeOrder.product === 'stars'
                    ? `${activeOrder.quantity.toLocaleString()} Stars`
                    : `Premium · ${activeOrder.quantity} months`}{' '}
                  for <span className="text-white font-medium">{activeOrder.recipient}</span>
                </span>
              </div>
            </div>

            {!isPaid && !isExpired && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold tabular-nums shrink-0">
                <Clock size={12} />
                <span>{formatTimer(remainingSec)}</span>
              </div>
            )}
          </div>

          {isPaid ? (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 space-y-3 text-center">
              <CheckCircle2 size={40} className="mx-auto text-emerald-400" />
              <div className="text-base font-bold text-white">
                {activeOrder.status === 'delivered'
                  ? 'Delivered!'
                  : 'Payment Confirmed · Pending Delivery'}
              </div>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                Your transfer was verified on-chain. Our team has been notified and will
                deliver {activeOrder.product === 'stars' ? 'your Stars' : 'Telegram Premium'}{' '}
                to <span className="text-white font-semibold">{activeOrder.recipient}</span>.
              </p>
              {activeOrder.txUrl && (
                <a
                  href={activeOrder.txUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#60A5FA] hover:underline"
                >
                  <span>View transaction</span>
                  <ExternalLink size={12} />
                </a>
              )}
              <button
                type="button"
                onClick={() => setBottomTab('my-items')}
                className="w-full h-11 rounded-xl bg-[#2F6BFF] hover:bg-[#4279FF] text-sm font-semibold text-white"
              >
                Track in My Items
              </button>
            </div>
          ) : isExpired ? (
            <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 text-center space-y-3">
              <div className="text-sm font-bold text-red-300">Order Expired</div>
              <p className="text-xs text-[#8E8E93]">
                The 30-minute payment window ended. Create a new order to get a fresh exact amount.
              </p>
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="px-5 h-10 rounded-xl bg-[#2F6BFF] text-xs font-semibold text-white"
              >
                New Order
              </button>
            </div>
          ) : (
            <>
              {/* Network warning */}
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-400" />
                <span>{option.warning}</span>
              </div>

              {/* Exact Unique Amount */}
              <div className="rounded-2xl bg-[#13151B] border border-white/[0.07] p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#8E8E93]">
                    Send EXACT amount
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 flex-wrap min-w-0">
                    <CurrencyIcon currency={activeOrder.coin} size={20} />
                    <span className="text-base sm:text-lg font-bold text-white tabular-nums break-all min-w-0">
                      {activeOrder.amount} {activeOrder.coin}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#8E8E93] mt-0.5 tabular-nums">
                    Price locked for 30 min · ≈ ${activeOrder.usdAmount.toFixed(2)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyWithTick('amount', activeOrder.amount, 'Exact amount')}
                  aria-label="Copy exact amount"
                  className="w-9 h-9 rounded-xl bg-white/[0.07] hover:bg-white/15 flex items-center justify-center text-white shrink-0"
                >
                  {copiedKey === 'amount' ? (
                    <Check size={16} className="text-emerald-400" strokeWidth={2.5} />
                  ) : (
                    <Copy size={16} />
                  )}
                </button>
              </div>

              {/* QR Code & Address */}
              <div className="rounded-2xl bg-[#13151B] border border-white/[0.07] p-4 flex flex-col items-center gap-3">
                <div className="p-3 rounded-2xl bg-white">
                  <QRCodeSVG
                    value={activeOrder.payAddress}
                    size={168}
                    level="M"
                    includeMargin={false}
                  />
                </div>
                <div className="w-full min-w-0 flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#1E212B] border border-white/[0.06]">
                  <span className="text-xs font-mono text-white/90 min-w-0 truncate">
                    {shortenAddress(activeOrder.payAddress, 6, 4)}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyWithTick('addr', activeOrder.payAddress, 'Address')}
                    aria-label="Copy payment address"
                    className="w-8 h-8 rounded-lg bg-white/[0.07] hover:bg-white/15 flex items-center justify-center text-white shrink-0"
                  >
                    {copiedKey === 'addr' ? (
                      <Check size={14} className="text-emerald-400" strokeWidth={2.5} />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs text-[#8E8E93]">
                  <NetworkIcon network={activeOrder.network} size={14} />
                  <span>Network: {option.networkLabel}</span>
                </div>
              </div>

              {/* TON Connect direct button for TON routes */}
              {option.viaTonConnect && (
                <button
                  type="button"
                  disabled={payingTon}
                  onClick={() => void handlePayWithTonConnect()}
                  className="w-full h-12 rounded-2xl bg-[#0098EA] hover:bg-[#00A8FF] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  <Wallet size={17} />
                  <span>
                    {tonWallet
                      ? payingTon
                        ? 'Opening wallet...'
                        : `Pay ${activeOrder.amount} ${activeOrder.coin} via TON Connect`
                      : 'Connect TON Wallet to Pay'}
                  </span>
                </button>
              )}

              {/* Submit TX hash for on-chain verification */}
              <div className="space-y-2 pt-1">
                <label className="block text-xs font-semibold text-white">
                  Submit transaction hash to verify on-chain
                </label>
                <input
                  type="text"
                  value={txHashInput}
                  onChange={(e) => setTxHashInput(e.target.value)}
                  placeholder={
                    activeOrder.network === 'ton'
                      ? 'TON transaction hash...'
                      : activeOrder.network === 'tron'
                        ? 'TRON tx hash...'
                        : '0x...'
                  }
                  className="w-full h-11 px-3.5 rounded-xl bg-[#13151B] border border-white/10 text-xs font-mono text-white placeholder-[#8E8E93] focus:outline-none focus:border-[#2F6BFF]"
                />
                <button
                  type="button"
                  disabled={verifying || txHashInput.trim().length < 16}
                  onClick={() => void handleVerifyTx()}
                  className="w-full h-12 rounded-2xl bg-[#2F6BFF] hover:bg-[#4279FF] disabled:bg-[#1D2A4A] disabled:text-white/40 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <ShieldCheck size={17} />
                  <span>{verifying ? 'Verifying on-chain...' : 'Verify Payment'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // --- Main Stars / Premium Selection Form ---
  return (
    <div className="space-y-5 pb-10">
      {/* Sub-tabs: Stars | Premium */}
      <div className="grid grid-cols-2 border-b border-white/[0.08] -mx-3 sm:-mx-5 px-3 sm:px-5">
        {(
          [
            { id: 'stars', label: 'Stars' },
            { id: 'premium', label: 'Premium' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              hapticSelection();
              setSubTab(t.id);
            }}
            className={`py-3 text-[15px] font-semibold border-b-2 transition-colors ${
              subTab === t.id
                ? 'border-white text-white'
                : 'border-transparent text-[#8E8E93] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Recipient */}
      <div className="space-y-2">
        <h2 className="text-base font-bold text-white">Recipient @username</h2>
        {isRecipientConfirmed && confirmedRecipient ? (
          <div className="min-h-12 px-3 py-2 rounded-2xl bg-[#18181B] border border-[#2F6BFF]/40 flex items-center gap-3 min-w-0">
            {confirmedRecipient.photo && !avatarFailed ? (
              <img
                src={confirmedRecipient.photo}
                alt={getRecipientFirstName(confirmedRecipient.name, confirmedRecipient.username)}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-9 h-9 rounded-full object-cover shrink-0 bg-white/10"
              />
            ) : (
              <div
                className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white text-sm font-bold select-none"
                style={{
                  background: getRecipientGradient(
                    confirmedRecipient.username || confirmedRecipient.name
                  ),
                }}
                aria-hidden="true"
              >
                {getRecipientInitial(confirmedRecipient.name, confirmedRecipient.username)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-white truncate">
                {getRecipientFirstName(confirmedRecipient.name, confirmedRecipient.username)}
              </div>
              <div className="text-xs text-[#8E8E93] truncate">
                @{confirmedRecipient.username}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                lookupSeqRef.current += 1;
                if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
                if (lookupAbortRef.current) lookupAbortRef.current.abort();
                setConfirmedRecipient(null);
                setLookupError(null);
                setLookupLoading(false);
                setAvatarFailed(false);
                setRecipient('');
                requestAnimationFrame(() => recipientInputRef.current?.focus());
              }}
              aria-label="Clear recipient"
              className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/15 flex items-center justify-center text-[#8E8E93] hover:text-white transition-colors shrink-0"
            >
              <X size={15} />
            </button>
          </div>
        ) : (
          <div className="h-12 px-4 rounded-2xl bg-[#18181B] border border-white/10 focus-within:border-[#2F6BFF] flex items-center gap-2.5 min-w-0">
            <Send size={16} className="text-[#8E8E93] shrink-0" />
            <input
              ref={recipientInputRef}
              type="text"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="@username or t.me/username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="w-full min-w-0 bg-transparent text-sm text-white placeholder-[#8E8E93] focus:outline-none"
            />
            {lookupLoading && (
              <Loader2
                size={16}
                className="text-[#60A5FA] animate-spin shrink-0"
                aria-label="Searching recipient"
              />
            )}
          </div>
        )}
        {!isRecipientConfirmed && cleanRecipient.length > 0 && !recipientValid && (
          <p className="text-xs text-red-400">
            Username must be 5–32 characters (letters, numbers, underscores).
          </p>
        )}
        {!isRecipientConfirmed && lookupError && (
          <p className="text-xs text-red-400 break-words">{lookupError}</p>
        )}
      </div>

      {/* Quantity (Stars) or Duration (Premium) */}
      {subTab === 'stars' ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white">Stars amount</h2>
            <span className="text-xs text-[#8E8E93] tabular-nums shrink-0">
              50 – 1,000,000
            </span>
          </div>
          <div className="h-12 px-3.5 rounded-2xl bg-[#18181B] border border-white/10 focus-within:border-[#2F6BFF] flex items-center gap-2 min-w-0">
            <TelegramStarIcon size={18} />
            <input
              type="number"
              min="50"
              max="1000000"
              value={starsQty}
              onChange={(e) => setStarsQty(e.target.value)}
              placeholder="50 to 1,000,000"
              className="w-full min-w-0 bg-transparent text-sm text-white placeholder-[#8E8E93] tabular-nums focus:outline-none"
            />
            {starsQtyValid && usdTotal !== null && !quoteError && (
              <span className="text-xs font-semibold text-[#60A5FA] tabular-nums shrink-0">
                ≈ ${usdTotal.toFixed(2)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_STARS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  hapticSelection();
                  setStarsQty(String(q));
                }}
                className={`px-3 h-8 rounded-xl text-xs font-semibold tabular-nums border shrink-0 transition-colors ${
                  parsedStars === q
                    ? 'bg-[#2F6BFF]/20 border-[#2F6BFF] text-white'
                    : 'bg-[#1C1C1F] border-white/[0.06] text-[#8E8E93] hover:text-white'
                }`}
              >
                {q.toLocaleString()}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <h2 className="text-base font-bold text-white">Choose duration</h2>
          <div className="space-y-2">
            {(
              [
                { months: 3 as const, label: '3 months', quote: premiumPrices?.months3 ?? null },
                { months: 6 as const, label: '6 months', quote: premiumPrices?.months6 ?? null },
                { months: 12 as const, label: '12 months', quote: premiumPrices?.months12 ?? null },
              ]
            ).map((plan) => {
              const selected = premiumMonths === plan.months;
              return (
                <button
                  key={plan.months}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setPremiumMonths(plan.months);
                  }}
                  className={`w-full min-h-[56px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-2 transition-colors ${
                    selected
                      ? 'bg-[#171E30] border-[#2F6BFF]'
                      : 'bg-[#1A1A1D] border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        selected ? 'border-[#2F6BFF]' : 'border-[#8E8E93]'
                      }`}
                    >
                      {selected && <span className="w-2.5 h-2.5 rounded-full bg-[#2F6BFF]" />}
                    </span>
                    <span className="text-sm font-semibold text-white truncate">{plan.label}</span>
                  </div>
                  <div className="text-right min-w-0 shrink-0 tabular-nums">
                    {premiumLoading && !plan.quote ? (
                      <div className="h-4 w-16 rounded bg-white/10 animate-pulse" />
                    ) : plan.quote ? (
                      <>
                        <div className="inline-flex items-center justify-end gap-1 text-sm font-bold text-white">
                          <CurrencyIcon currency="GRAM" size={14} />
                          <span>{plan.quote.gram.toFixed(2)}</span>
                        </div>
                        <div className="text-[11px] text-[#8E8E93]">
                          {plan.quote.usd !== null ? `≈ $${plan.quote.usd.toFixed(2)}` : '—'}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs text-[#8E8E93]">—</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Payment Method (no Lucky Buy) */}
      <div className="space-y-2.5">
        <h2 className="text-base font-bold text-white">Payment method</h2>
        <div className="grid grid-cols-1 gap-2">
          {PAYMENT_OPTIONS.map((opt) => {
            const selected = opt.id === selectedPayId;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  hapticSelection();
                  setSelectedPayId(opt.id);
                }}
                className={`w-full px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-2.5 text-left transition-colors ${
                  selected
                    ? 'bg-[#171E30] border-[#2F6BFF]'
                    : 'bg-[#18181B] border-white/[0.06] hover:border-white/15'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      selected ? 'border-[#2F6BFF]' : 'border-[#8E8E93]'
                    }`}
                  >
                    {selected && <span className="w-2 h-2 rounded-full bg-[#2F6BFF]" />}
                  </span>
                  <CurrencyIcon currency={opt.coin} size={22} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white flex items-center gap-1.5 flex-wrap">
                      <span>{opt.coin}</span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/[0.07] text-[10px] font-medium text-[#A1A1AA]">
                        <NetworkIcon network={opt.network} size={11} />
                        {opt.networkLabel}
                      </span>
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-[#8E8E93] shrink-0">
                  {opt.viaTonConnect ? 'TON Connect' : 'QR + TX'}
                </span>
              </button>
            );
          })}
        </div>
        {!routeConfigured && (
          <p className="text-xs text-amber-300 px-1">
            Admin has not configured the receiving address for {selectedOption.networkLabel} yet.
          </p>
        )}
      </div>

      {/* Live Rate Error Banner with Retry */}
      {(quoteError || missingUsdRateForStablecoin) && (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/25 p-3.5 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="text-xs font-semibold text-red-200">
              {missingUsdRateForStablecoin
                ? `Live GRAM/USD rate unavailable for ${selectedOption.coin}`
                : 'Live rate unavailable'}
            </div>
            <div className="text-[11px] text-red-200/80 break-words">
              {missingUsdRateForStablecoin
                ? 'Choose GRAM or retry fetching the live conversion rate.'
                : quoteErrorMessage}
            </div>
          </div>
          <button
            type="button"
            disabled={quoteFetching}
            onClick={() => {
              if (subTab === 'stars') void refetchStarsQuote();
              else void refetchPremiumPrices();
            }}
            className="shrink-0 inline-flex items-center gap-1 px-3 h-8 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-400/30 text-xs font-semibold text-white disabled:opacity-50"
          >
            <RefreshCw size={12} className={quoteFetching ? 'animate-spin' : ''} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Live Estimate Box (overflow-safe at 320px/360px) */}
      <div className="rounded-2xl bg-[#1A1C22] border border-white/[0.06] p-3.5 flex items-center justify-between gap-2 min-w-0">
        <span className="text-xs text-[#8E8E93] shrink-0">Estimated total</span>
        <div className="min-w-0 flex flex-col items-end text-right tabular-nums">
          {quoteLoading ? (
            <div className="h-5 w-24 rounded bg-white/10 animate-pulse" />
          ) : gramTotal !== null && !quoteError ? (
            <>
              <div className="inline-flex items-center justify-end gap-1.5 flex-wrap max-w-full text-sm font-bold text-white break-all">
                <CurrencyIcon currency={selectedOption.coin} size={16} />
                <span>
                  {estCoinAmount !== null
                    ? `${estCoinAmount.toFixed(selectedOption.coin === 'GRAM' ? 4 : 2)} ${selectedOption.coin}`
                    : '—'}
                </span>
              </div>
              <div className="text-[11px] text-[#8E8E93] break-all max-w-full">
                {selectedOption.coin === 'GRAM'
                  ? usdTotal !== null
                    ? `≈ $${usdTotal.toFixed(2)}`
                    : 'USD rate unavailable'
                  : `${gramTotal.toFixed(4)} GRAM${usdTotal !== null ? ` · ≈ $${usdTotal.toFixed(2)}` : ''}`}
              </div>
            </>
          ) : (
            <span className="text-sm font-semibold text-[#8E8E93]">—</span>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={!canSubmit}
        onClick={() => void handleCreateOrder()}
        className={`w-full h-12 rounded-2xl text-sm font-semibold transition-all inline-flex items-center justify-center gap-2 ${
          canSubmit
            ? 'bg-[#2F6BFF] hover:bg-[#4279FF] text-white shadow-lg shadow-[#2F6BFF]/25'
            : 'bg-[#1D2A4A] text-white/40 cursor-not-allowed'
        }`}
      >
        {subTab === 'stars' && <TelegramStarIcon size={17} />}
        <span>
          {creating
            ? 'Locking price & creating order...'
            : quoteError
              ? 'Rate unavailable — Retry above'
              : quoteLoading
                ? 'Loading live price...'
                : subTab === 'stars'
                  ? 'Order Telegram Stars'
                  : 'Order Telegram Premium'}
        </span>
      </button>
    </div>
  );
};
