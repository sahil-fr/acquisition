import React from 'react';
import { MarketToolbar } from './MarketToolbar';
import { EmptyMascot } from './EmptyMascot';

export const BundlesTab: React.FC = () => {
  return (
    <div className="space-y-4 pb-6">
      <MarketToolbar showGiftFilters={false} />
      <EmptyMascot
        title="No bundles available"
        subtitle="Bundle listings are not exposed by the Marketapp public API."
      />
    </div>
  );
};
