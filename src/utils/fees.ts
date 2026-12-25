import { CheckoutBreakdown, CurrencyCode } from '../types/marketplace';

export const PLATFORM_FEE_RATE = 0.02; // 2% Acquisition platform fee
export const TON_USD_RATE = 0.745; // Reference conversion for display
export const USDT_TON_RATE = 1.3426; // 1 USDT ≈ 1.3426 TON/GRAM
export const NETWORK_FEE_TON = 0.1;
export const NETWORK_FEE_REFUND_TON = 0.045;

export function roundCrypto(value: number, decimals = 4): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function toUsd(amount: number, currency: CurrencyCode): number {
  if (currency === 'USDT') return roundCrypto(amount, 2);
  return roundCrypto(amount * TON_USD_RATE, 2);
}

/**
 * Computes transparent checkout breakdown with 2% Acquisition platform fee + network fee.
 * In Phase 2, the authoritative fee split to FEE_WALLET is computed server-side inside
 * the TON transaction builder and never trusted from the client.
 */
export function calculateCheckoutBreakdown(
  basePrice: number,
  currency: CurrencyCode
): CheckoutBreakdown {
  const safeBase = Math.max(0, basePrice);
  const platformFee = roundCrypto(safeBase * PLATFORM_FEE_RATE, 4);
  const networkFee = currency === 'USDT' ? 0.08 : NETWORK_FEE_TON;
  const networkFeeRefundEstimate = currency === 'USDT' ? 0.03 : NETWORK_FEE_REFUND_TON;
  const totalPayable = roundCrypto(safeBase + platformFee + networkFee, 4);

  return {
    basePrice: roundCrypto(safeBase, 4),
    platformFeeRate: PLATFORM_FEE_RATE,
    platformFee,
    networkFee,
    networkFeeRefundEstimate,
    totalPayable,
    currency,
    usdEquivalent: toUsd(safeBase + platformFee, currency),
  };
}

export function formatCryptoPrice(amount: number): string {
  if (amount >= 1000) {
    const fixed = amount % 1 === 0 ? amount.toFixed(0) : amount.toFixed(2);
    const [intPart, decPart] = fixed.split('.');
    const spaced = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return decPart ? `${spaced}.${decPart}` : spaced;
  }
  if (amount < 0.1) {
    return Number(amount.toFixed(6)).toString();
  }
  return Number(amount.toFixed(2)).toString();
}

export function formatCompactCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(count);
}

export function shortenAddress(address: string, head = 6, tail = 4): string {
  if (!address) return '';
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}...${address.slice(-tail)}`;
}
