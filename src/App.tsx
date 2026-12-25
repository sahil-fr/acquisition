/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TonConnectUIProvider } from '@tonconnect/ui-react';
import { useAppStore } from './store/useAppStore';
import {
  getTelegramUser,
  initTelegramWebApp,
  syncTelegramBackButton,
  verifyTelegramSessionOnBackend,
} from './utils/telegram';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingScreen } from './components/LoadingScreen';
import { AppHeader } from './components/AppHeader';
import { BottomNav } from './components/BottomNav';
import { MarketScreen } from './components/MarketScreen';
import { StarsScreen } from './components/StarsScreen';
import { ExplorerScreen } from './components/ExplorerScreen';
import { CartScreen } from './components/CartScreen';
import { MyItemsScreen } from './components/MyItemsScreen';
import { ItemDetailPage } from './components/ItemDetailPage';
import { FiltersSheet } from './components/FiltersSheet';
import { CollectionsSheet } from './components/CollectionsSheet';
import { AttributeSheet } from './components/AttributeSheet';
import { MakeOfferModal } from './components/MakeOfferModal';
import { WalletConnectModal } from './components/WalletConnectModal';
import { CheckoutModal } from './components/CheckoutModal';
import { UtilitySheets } from './components/UtilitySheets';
import { ToastContainer } from './components/ToastContainer';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const AppShell: React.FC = () => {
  const splashVisible = useAppStore((s) => s.splashVisible);
  const setSplashVisible = useAppStore((s) => s.setSplashVisible);
  const bottomTab = useAppStore((s) => s.bottomTab);
  const setBottomTab = useAppStore((s) => s.setBottomTab);
  const selectedItemSnapshot = useAppStore((s) => s.selectedItemSnapshot);
  const closeItemDetail = useAppStore((s) => s.closeItemDetail);
  const setTelegramUser = useAppStore((s) => s.setTelegramUser);

  useEffect(() => {
    initTelegramWebApp();
    const localTg = getTelegramUser();
    if (localTg) {
      setTelegramUser(localTg);
    }
    void verifyTelegramSessionOnBackend().then((verified) => {
      if (verified) setTelegramUser(verified);
    });
  }, [setTelegramUser]);

  useEffect(() => {
    const canGoBack = Boolean(selectedItemSnapshot) || bottomTab !== 'market';
    return syncTelegramBackButton(canGoBack, () => {
      if (selectedItemSnapshot) {
        closeItemDetail();
      } else if (bottomTab !== 'market') {
        setBottomTab('market');
      }
    });
  }, [selectedItemSnapshot, bottomTab, closeItemDetail, setBottomTab]);

  return (
    <div className="min-h-screen bg-[#121212] text-white flex flex-col">
      {splashVisible && (
        <LoadingScreen onComplete={() => setSplashVisible(false)} />
      )}

      <AppHeader />

      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-5 pt-2 pb-20">
        {selectedItemSnapshot ? (
          <ItemDetailPage item={selectedItemSnapshot} />
        ) : (
          <>
            {bottomTab === 'market' && <MarketScreen />}
            {bottomTab === 'stars' && <StarsScreen />}
            {bottomTab === 'explorer' && <ExplorerScreen />}
            {bottomTab === 'cart' && <CartScreen />}
            {bottomTab === 'my-items' && <MyItemsScreen />}
          </>
        )}
      </main>

      <BottomNav />

      {/* Sheets & Modals */}
      <FiltersSheet />
      <CollectionsSheet />
      <AttributeSheet />
      <MakeOfferModal />
      <WalletConnectModal />
      <CheckoutModal />
      <UtilitySheets />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  const manifestUrl = useMemo(() => {
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/tonconnect-manifest.json`;
    }
    return 'https://aquisition.app/tonconnect-manifest.json';
  }, []);

  return (
    <ErrorBoundary>
      <TonConnectUIProvider manifestUrl={manifestUrl}>
        <QueryClientProvider client={queryClient}>
          <AppShell />
        </QueryClientProvider>
      </TonConnectUIProvider>
    </ErrorBoundary>
  );
}
