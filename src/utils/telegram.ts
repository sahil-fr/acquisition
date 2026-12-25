import WebApp from '@twa-dev/sdk';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData?: string;
      };
    };
  }
}

export interface TelegramProfile {
  id?: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
  verified?: boolean;
}

let initialized = false;

export function isTelegramEnv(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.Telegram?.WebApp?.initData);
}

export function getTelegramInitData(): string {
  if (typeof window === 'undefined') return '';
  return window.Telegram?.WebApp?.initData || '';
}

export function initTelegramWebApp(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  try {
    WebApp.ready();
    WebApp.expand();
    WebApp.setHeaderColor('#121212');
    WebApp.setBackgroundColor('#121212');
    if (typeof WebApp.disableVerticalSwipes === 'function') {
      WebApp.disableVerticalSwipes();
    }
  } catch {
    // Graceful no-op outside Telegram WebView
  }
}

export function getTelegramUser(): TelegramProfile | null {
  try {
    const user = WebApp.initDataUnsafe?.user as
      | {
          id: number;
          first_name: string;
          last_name?: string;
          username?: string;
          photo_url?: string;
        }
      | undefined;
    if (user?.first_name) {
      return {
        id: user.id,
        firstName: user.first_name,
        lastName: user.last_name,
        username: user.username,
        photoUrl: user.photo_url,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function verifyTelegramSessionOnBackend(): Promise<TelegramProfile | null> {
  const initData = getTelegramInitData();
  if (!initData) return null;
  try {
    const res = await fetch('/api/auth/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      verified: boolean;
      user?: {
        id: number;
        firstName: string;
        lastName?: string;
        username?: string;
        photoUrl?: string;
      } | null;
    };
    if (data.verified && data.user) {
      return { ...data.user, verified: true };
    }
  } catch {
    // ignore network errors
  }
  return null;
}

export function hapticImpact(
  style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft' = 'light'
): void {
  try {
    WebApp.HapticFeedback?.impactOccurred(style);
  } catch {
    // ignore
  }
}

export function hapticSelection(): void {
  try {
    WebApp.HapticFeedback?.selectionChanged();
  } catch {
    // ignore
  }
}

export function hapticNotification(
  type: 'error' | 'success' | 'warning' = 'success'
): void {
  try {
    WebApp.HapticFeedback?.notificationOccurred(type);
  } catch {
    // ignore
  }
}

export function syncTelegramBackButton(
  visible: boolean,
  onBack: () => void
): () => void {
  try {
    if (!WebApp.BackButton) return () => {};
    if (visible) {
      WebApp.BackButton.show();
      WebApp.BackButton.onClick(onBack);
    } else {
      WebApp.BackButton.hide();
    }
    return () => {
      try {
        WebApp.BackButton.offClick(onBack);
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}
