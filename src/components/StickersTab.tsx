import React from 'react';
import { MarketToolbar } from './MarketToolbar';
import { EmptyMascot } from './EmptyMascot';

export const StickersTab: React.FC = () => {
  return (
    <div className="space-y-4 pb-6">
      <MarketToolbar showGiftFilters={false} />
      <EmptyMascot
        title="No stickers available"
        subtitle="Sticker listings are not exposed by the Marketapp public API."
      />
    </div>
  );
};
