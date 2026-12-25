import React from 'react';
import {
  Flame,
  Wand2,
  Sparkles,
  Martini,
  Gift,
  Candy,
  Shield,
  Box,
  CircleDot,
  Hand,
  Star,
} from 'lucide-react';
import TokenUSDT from '@web3icons/react/icons/tokens/TokenUSDT';
import TokenUSDC from '@web3icons/react/icons/tokens/TokenUSDC';
import NetworkTon from '@web3icons/react/icons/networks/NetworkTon';
import NetworkEthereum from '@web3icons/react/icons/networks/NetworkEthereum';
import NetworkBinanceSmartChain from '@web3icons/react/icons/networks/NetworkBinanceSmartChain';
import NetworkPolygon from '@web3icons/react/icons/networks/NetworkPolygon';
import NetworkBase from '@web3icons/react/icons/networks/NetworkBase';
import NetworkTron from '@web3icons/react/icons/networks/NetworkTron';
import { CurrencyCode } from '../types/marketplace';

/**
 * Official coin icons:
 * - GRAM (native marketplace coin on TON network): official ton.org/media badge SVG (/assets/gram-badge.svg)
 * - USDT / USDC: official @web3icons/react SVGs
 * - TON passed as a coin displays the official GRAM badge so the coin is consistently GRAM everywhere.
 */
export const CurrencyIcon: React.FC<{
  currency: CurrencyCode;
  size?: number;
  className?: string;
}> = ({ currency, size = 18, className = '' }) => {
  if (currency === 'USDT') {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden ${className}`}
        style={{ width: size, height: size }}
        aria-label="USDT"
      >
        <TokenUSDT variant="branded" size={size} />
      </span>
    );
  }

  if (currency === 'USDC') {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden ${className}`}
        style={{ width: size, height: size }}
        aria-label="USDC"
      >
        <TokenUSDC variant="branded" size={size} />
      </span>
    );
  }

  return (
    <img
      src="/assets/gram-badge.svg"
      alt="GRAM"
      width={size}
      height={size}
      className={`inline-block shrink-0 rounded-full object-contain ${className}`}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
};

export type ChainNetworkId = 'ton' | 'ethereum' | 'bsc' | 'polygon' | 'base' | 'tron';

export const NetworkIcon: React.FC<{
  network: ChainNetworkId;
  size?: number;
  className?: string;
}> = ({ network, size = 18, className = '' }) => {
  const wrap = `inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden ${className}`;
  const style = { width: size, height: size };

  switch (network) {
    case 'ethereum':
      return (
        <span className={wrap} style={style} aria-label="Ethereum">
          <NetworkEthereum variant="branded" size={size} />
        </span>
      );
    case 'bsc':
      return (
        <span className={wrap} style={style} aria-label="BSC">
          <NetworkBinanceSmartChain variant="branded" size={size} />
        </span>
      );
    case 'polygon':
      return (
        <span className={wrap} style={style} aria-label="Polygon">
          <NetworkPolygon variant="branded" size={size} />
        </span>
      );
    case 'base':
      return (
        <span className={wrap} style={style} aria-label="Base">
          <NetworkBase variant="branded" size={size} />
        </span>
      );
    case 'tron':
      return (
        <span className={wrap} style={style} aria-label="TRON">
          <NetworkTron variant="branded" size={size} />
        </span>
      );
    case 'ton':
    default:
      return (
        <span className={wrap} style={style} aria-label="TON Network">
          <NetworkTon variant="branded" size={size} />
        </span>
      );
  }
};

export const SymbolGlyph: React.FC<{
  iconKey?: string;
  size?: number;
  className?: string;
}> = ({ iconKey, size = 18, className = '' }) => {
  const props = { size, strokeWidth: 2, className };
  switch (iconKey) {
    case 'candle':
      return <Flame {...props} />;
    case 'magic_wand':
      return <Wand2 {...props} />;
    case 'shooting_star':
      return <Sparkles {...props} />;
    case 'cocktail':
      return <Martini {...props} />;
    case 'gift_box':
      return <Gift {...props} />;
    case 'candy':
      return <Candy {...props} />;
    case 'wolf':
      return <Shield {...props} />;
    case 'chest':
      return <Box {...props} />;
    case 'bubbles':
      return <CircleDot {...props} />;
    case 'hamsa':
      return <Hand {...props} />;
    default:
      return <Star {...props} />;
  }
};
