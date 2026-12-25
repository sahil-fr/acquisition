import { createHash } from 'crypto';
import type { PaymentCoin, PaymentNetwork, StarsOrder } from './orders.ts';

// Official mainnet token contracts
const EVM_TOKEN_CONTRACTS: Record<string, { contract: string; decimals: number; rpc: string; explorerTx: string }> = {
  'USDT:ethereum': {
    contract: '0xdac17f958d2ee523a2206206994597c13d831ec7',
    decimals: 6,
    rpc: process.env.ETH_RPC_URL?.trim() || 'https://ethereum-rpc.publicnode.com',
    explorerTx: 'https://etherscan.io/tx/',
  },
  'USDT:polygon': {
    contract: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f',
    decimals: 6,
    rpc: process.env.POLYGON_RPC_URL?.trim() || 'https://polygon-bor-rpc.publicnode.com',
    explorerTx: 'https://polygonscan.com/tx/',
  },
  'USDT:bsc': {
    // BSC-USD (USDT on BNB Smart Chain) uses 18 decimals
    contract: '0x55d398326f99059ff775485246999027b3197955',
    decimals: 18,
    rpc: process.env.BSC_RPC_URL?.trim() || 'https://bsc-rpc.publicnode.com',
    explorerTx: 'https://bscscan.com/tx/',
  },
  'USDC:ethereum': {
    contract: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
    decimals: 6,
    rpc: process.env.ETH_RPC_URL?.trim() || 'https://ethereum-rpc.publicnode.com',
    explorerTx: 'https://etherscan.io/tx/',
  },
  'USDC:polygon': {
    contract: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359',
    decimals: 6,
    rpc: process.env.POLYGON_RPC_URL?.trim() || 'https://polygon-bor-rpc.publicnode.com',
    explorerTx: 'https://polygonscan.com/tx/',
  },
  'USDC:base': {
    contract: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
    decimals: 6,
    rpc: process.env.BASE_RPC_URL?.trim() || 'https://base-rpc.publicnode.com',
    explorerTx: 'https://basescan.org/tx/',
  },
};

const TRON_USDT_CONTRACT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const TON_USDT_MASTER = 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs';

const ERC20_TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function base58Decode(input: string): Buffer | null {
  let num = 0n;
  for (const ch of input) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx === -1) return null;
    num = num * 58n + BigInt(idx);
  }
  let hex = num.toString(16);
  if (hex.length % 2 !== 0) hex = `0${hex}`;
  const leadingZeros = input.match(/^1*/)?.[0].length ?? 0;
  return Buffer.concat([Buffer.alloc(leadingZeros, 0), Buffer.from(hex, 'hex')]);
}

function tronBase58ToHex41(addr: string): string | null {
  const raw = base58Decode(addr.trim());
  if (!raw || raw.length !== 25) return null;
  const payload = raw.subarray(0, 21);
  const checksum = raw.subarray(21);
  const hash = createHash('sha256').update(createHash('sha256').update(payload).digest()).digest();
  if (!hash.subarray(0, 4).equals(checksum)) return null;
  return payload.toString('hex').toLowerCase(); // 41 + 20-byte address
}

export function getExplorerTxUrl(network: PaymentNetwork, txHash: string): string {
  const clean = txHash.trim();
  switch (network) {
    case 'ethereum':
      return `https://etherscan.io/tx/${clean}`;
    case 'polygon':
      return `https://polygonscan.com/tx/${clean}`;
    case 'bsc':
      return `https://bscscan.com/tx/${clean}`;
    case 'base':
      return `https://basescan.org/tx/${clean}`;
    case 'tron':
      return `https://tronscan.org/#/transaction/${clean}`;
    case 'ton':
    default:
      return `https://tonviewer.com/transaction/${clean}`;
  }
}

export interface VerificationResult {
  ok: boolean;
  txUrl?: string;
  error?: string;
}

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function evmRpc<T>(rpcUrl: string, method: string, params: unknown[]): Promise<T> {
  const data = await fetchJsonWithTimeout<{ result?: T; error?: { message?: string } }>(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (data.error) throw new Error(data.error.message || 'RPC error');
  return data.result as T;
}

async function verifyEvmTokenTx(order: StarsOrder, txHash: string): Promise<VerificationResult> {
  const routeKey = `${order.coin}:${order.network}`;
  const cfg = EVM_TOKEN_CONTRACTS[routeKey];
  if (!cfg) return { ok: false, error: `Unsupported EVM route ${routeKey}.` };

  const cleanHash = txHash.trim();
  if (!/^0x[a-fA-F0-9]{64}$/.test(cleanHash)) {
    return { ok: false, error: 'Invalid EVM transaction hash format (expected 0x + 64 hex chars).' };
  }

  const receipt = await evmRpc<{
    status?: string;
    blockNumber?: string;
    logs?: Array<{ address?: string; topics?: string[]; data?: string }>;
  } | null>(cfg.rpc, 'eth_getTransactionReceipt', [cleanHash]);

  if (!receipt) {
    return { ok: false, error: 'Transaction not found or not confirmed yet.' };
  }
  if (receipt.status !== '0x1') {
    return { ok: false, error: 'Transaction failed on-chain.' };
  }
  if (!receipt.blockNumber) {
    return { ok: false, error: 'Transaction is missing block confirmation.' };
  }

  // Verify timestamp window (order.createdAt - 2 min grace to order.expiresAt + 15 min grace)
  const block = await evmRpc<{ timestamp?: string } | null>(cfg.rpc, 'eth_getBlockByNumber', [
    receipt.blockNumber,
    false,
  ]);
  const blockTsMs = block?.timestamp ? Number(BigInt(block.timestamp)) * 1000 : 0;
  if (!blockTsMs || blockTsMs < order.createdAt - 2 * 60_000) {
    return { ok: false, error: 'Transaction timestamp is earlier than this order.' };
  }
  if (blockTsMs > order.expiresAt + 15 * 60_000) {
    return { ok: false, error: 'Transaction arrived after the 30-minute order window expired.' };
  }

  const expectedTo = order.payAddress.trim().toLowerCase().replace(/^0x/, '').padStart(64, '0');
  const expectedAmount = BigInt(order.amountUnits);
  const logs = receipt.logs ?? [];

  const matched = logs.some((log) => {
    if (!log.address || log.address.toLowerCase() !== cfg.contract) return false;
    const topics = log.topics ?? [];
    if (topics.length < 3 || topics[0]?.toLowerCase() !== ERC20_TRANSFER_TOPIC) return false;
    const toTopic = topics[2]?.toLowerCase().replace(/^0x/, '');
    if (toTopic !== expectedTo) return false;
    if (!log.data || log.data === '0x') return false;
    const amount = BigInt(log.data);
    return amount === expectedAmount;
  });

  if (!matched) {
    return {
      ok: false,
      error: `No matching ${order.coin} transfer of exactly ${order.amount} to our ${order.network.toUpperCase()} wallet was found in this TX.`,
    };
  }

  return { ok: true, txUrl: `${cfg.explorerTx}${cleanHash}` };
}

async function verifyTronUsdtTx(order: StarsOrder, txHash: string): Promise<VerificationResult> {
  const cleanHash = txHash.trim().replace(/^0x/, '');
  if (!/^[a-fA-F0-9]{64}$/.test(cleanHash)) {
    return { ok: false, error: 'Invalid TRON transaction hash format.' };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.TRONGRID_API_KEY?.trim()) {
    headers['TRON-PRO-API-KEY'] = process.env.TRONGRID_API_KEY.trim();
  }

  const info = await fetchJsonWithTimeout<{
    id?: string;
    blockTimeStamp?: number;
    receipt?: { result?: string };
    log?: Array<{ address?: string; topics?: string[]; data?: string }>;
  }>('https://api.trongrid.io/wallet/gettransactioninfobyid', {
    method: 'POST',
    headers,
    body: JSON.stringify({ value: cleanHash }),
  });

  if (!info || !info.id) {
    return { ok: false, error: 'TRON transaction not found or not confirmed yet.' };
  }
  if (info.receipt?.result && info.receipt.result !== 'SUCCESS') {
    return { ok: false, error: `TRON transaction failed (${info.receipt.result}).` };
  }

  const txTsMs = info.blockTimeStamp ?? 0;
  if (!txTsMs || txTsMs < order.createdAt - 2 * 60_000) {
    return { ok: false, error: 'Transaction timestamp is earlier than this order.' };
  }
  if (txTsMs > order.expiresAt + 15 * 60_000) {
    return { ok: false, error: 'Transaction arrived after the 30-minute order window expired.' };
  }

  const contractHex41 = tronBase58ToHex41(TRON_USDT_CONTRACT);
  const receiverHex41 = tronBase58ToHex41(order.payAddress);
  if (!contractHex41 || !receiverHex41) {
    return { ok: false, error: 'Invalid TRON address configuration.' };
  }

  const contractNoPrefix = contractHex41.slice(2); // 20 bytes
  const expectedTo = receiverHex41.slice(2).padStart(64, '0');
  const expectedAmount = BigInt(order.amountUnits);
  const transferSig = ERC20_TRANSFER_TOPIC.slice(2);

  const matched = (info.log ?? []).some((log) => {
    const addr = (log.address ?? '').toLowerCase().replace(/^41/, '');
    if (addr !== contractNoPrefix) return false;
    const topics = log.topics ?? [];
    if (topics.length < 3 || topics[0]?.toLowerCase().replace(/^0x/, '') !== transferSig) return false;
    const toTopic = topics[2]?.toLowerCase().replace(/^0x/, '').padStart(64, '0');
    if (toTopic !== expectedTo) return false;
    if (!log.data) return false;
    const amount = BigInt(`0x${log.data.replace(/^0x/, '')}`);
    return amount === expectedAmount;
  });

  if (!matched) {
    return {
      ok: false,
      error: `No matching TRC-20 USDT transfer of exactly ${order.amount} to our TRON wallet was found in this TX.`,
    };
  }

  return { ok: true, txUrl: getExplorerTxUrl('tron', cleanHash) };
}

async function verifyTonTx(order: StarsOrder, txHash: string): Promise<VerificationResult> {
  const cleanHash = txHash.trim();
  if (cleanHash.length < 20) {
    return { ok: false, error: 'Invalid TON transaction hash or BOC.' };
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (process.env.TONCENTER_API_KEY?.trim()) {
    headers['X-API-Key'] = process.env.TONCENTER_API_KEY.trim();
  }

  // If user submitted USDT on TON, verify Jetton transfer from toncenter v3
  if (order.coin === 'USDT') {
    const url = `https://toncenter.com/api/v3/jetton/transfers?destination=${encodeURIComponent(order.payAddress)}&jetton_master=${encodeURIComponent(TON_USDT_MASTER)}&limit=30&sort=desc`;
    const data = await fetchJsonWithTimeout<{
      jetton_transfers?: Array<{
        transaction_hash?: string;
        transaction_now?: number;
        transaction_aborted?: boolean;
        amount?: string;
      }>;
    }>(url, { headers });

    const expectedAmount = BigInt(order.amountUnits);
    const hit = (data.jetton_transfers ?? []).find((t) => {
      if (t.transaction_aborted) return false;
      const hashMatch = (t.transaction_hash ?? '').toLowerCase() === cleanHash.toLowerCase();
      if (!hashMatch) return false;
      const tsMs = (t.transaction_now ?? 0) * 1000;
      if (tsMs < order.createdAt - 2 * 60_000 || tsMs > order.expiresAt + 15 * 60_000) return false;
      return BigInt(t.amount ?? '0') === expectedAmount;
    });

    if (!hit) {
      return {
        ok: false,
        error: `No confirmed USDT-TON transfer matching ${order.amount} USDT and this hash was found yet.`,
      };
    }
    return { ok: true, txUrl: getExplorerTxUrl('ton', cleanHash) };
  }

  // GRAM payment on TON network (verify incoming transaction value or jetton transfer)
  const url = `https://toncenter.com/api/v3/transactions?account=${encodeURIComponent(order.payAddress)}&limit=30&sort=desc`;
  const data = await fetchJsonWithTimeout<{
    transactions?: Array<{
      hash?: string;
      now?: number;
      description?: { aborted?: boolean };
      in_msg?: { value?: string };
    }>;
  }>(url, { headers });

  const expectedAmount = BigInt(order.amountUnits);
  const hit = (data.transactions ?? []).find((tx) => {
    if (tx.description?.aborted) return false;
    const hashMatch = (tx.hash ?? '').toLowerCase() === cleanHash.toLowerCase();
    if (!hashMatch) return false;
    const tsMs = (tx.now ?? 0) * 1000;
    if (tsMs < order.createdAt - 2 * 60_000 || tsMs > order.expiresAt + 15 * 60_000) return false;
    const val = BigInt(tx.in_msg?.value ?? '0');
    return val >= expectedAmount;
  });

  if (!hit) {
    return {
      ok: false,
      error: `No confirmed TON transaction matching ${order.amount} GRAM and this hash was found yet.`,
    };
  }

  return { ok: true, txUrl: getExplorerTxUrl('ton', cleanHash) };
}

export async function verifyOrderPaymentOnChain(
  order: StarsOrder,
  txHash: string
): Promise<VerificationResult> {
  try {
    if (order.network === 'tron') {
      return await verifyTronUsdtTx(order, txHash);
    }
    if (order.network === 'ton') {
      return await verifyTonTx(order, txHash);
    }
    return await verifyEvmTokenTx(order, txHash);
  } catch (err) {
    console.error('[ChainVerify Error]', err);
    return {
      ok: false,
      error: 'Could not reach blockchain node to verify transaction. Please retry in a few seconds.',
    };
  }
}

export function isSupportedCoinNetwork(coin: string, network: string): coin is PaymentCoin {
  const key = `${coin}:${network}`;
  return (
    key === 'GRAM:ton' ||
    key === 'USDT:ton' ||
    key === 'USDT:tron' ||
    Boolean(EVM_TOKEN_CONTRACTS[key])
  );
}
