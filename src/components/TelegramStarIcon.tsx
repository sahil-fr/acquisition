import React from 'react';

interface TelegramStarIconProps {
  size?: number;
  className?: string;
}

export const TelegramStarIcon: React.FC<TelegramStarIconProps> = ({
  size = 16,
  className = '',
}) => (
  <img
    src="/assets/telegram-star.svg"
    width={size}
    height={size}
    alt=""
    aria-hidden="true"
    draggable={false}
    style={{ width: size, height: size }}
    className={`inline-block shrink-0 align-middle select-none object-contain ${className}`}
  />
);
