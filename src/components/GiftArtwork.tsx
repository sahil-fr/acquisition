import React, { useEffect, useRef, useState } from 'react';
import lottie, { AnimationItem } from 'lottie-web';
import { SymbolGlyph } from './CurrencyIcon';

interface GiftArtworkProps {
  lottieKey: string;
  slug?: string;
  accentColor: string;
  backdropColor?: string;
  backdropSecondaryColor?: string;
  symbolIconKey?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const VALID_GIFT_SLUG_RE = /^[a-z0-9]+-\d+$/;
const MAX_LOTTIE_CACHE = 60;
const FAILED_TTL_MS = 60_000;

interface CacheEntry {
  data: unknown | null;
  failedAt?: number;
}

const lottieJsonCache = new Map<string, CacheEntry>();
const inFlightFetches = new Map<string, Promise<unknown | null>>();

function isValidLottieJson(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { layers?: unknown; v?: unknown };
  return Array.isArray(candidate.layers) && candidate.layers.length > 0;
}

function cloneLottieData(data: unknown): unknown {
  if (typeof structuredClone === 'function') {
    return structuredClone(data);
  }
  return JSON.parse(JSON.stringify(data));
}

function rememberLottie(slug: string, entry: CacheEntry): void {
  if (lottieJsonCache.has(slug)) {
    lottieJsonCache.delete(slug);
  } else if (lottieJsonCache.size >= MAX_LOTTIE_CACHE) {
    const oldestKey = lottieJsonCache.keys().next().value;
    if (oldestKey !== undefined) lottieJsonCache.delete(oldestKey);
  }
  lottieJsonCache.set(slug, entry);
}

async function fetchGiftLottieJson(slug: string): Promise<unknown | null> {
  const cached = lottieJsonCache.get(slug);
  if (cached) {
    if (cached.data) return cached.data;
    if (cached.failedAt && Date.now() - cached.failedAt < FAILED_TTL_MS) {
      return null;
    }
    lottieJsonCache.delete(slug);
  }

  const existing = inFlightFetches.get(slug);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(`/api/media/gift-lottie/${encodeURIComponent(slug)}`);
      if (!res.ok) {
        rememberLottie(slug, { data: null, failedAt: Date.now() });
        return null;
      }
      const json: unknown = await res.json();
      if (!isValidLottieJson(json)) {
        rememberLottie(slug, { data: null, failedAt: Date.now() });
        return null;
      }
      rememberLottie(slug, { data: json });
      return json;
    } catch {
      rememberLottie(slug, { data: null, failedAt: Date.now() });
      return null;
    } finally {
      inFlightFetches.delete(slug);
    }
  })();

  inFlightFetches.set(slug, promise);
  return promise;
}

export const GiftArtwork: React.FC<GiftArtworkProps> = ({
  lottieKey,
  slug,
  accentColor,
  backdropColor = '#252834',
  backdropSecondaryColor = '#16181F',
  symbolIconKey = 'bubbles',
  className = '',
  size = 'md',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isAnimReady, setIsAnimReady] = useState(false);
  const [animFailed, setAnimFailed] = useState(false);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<AnimationItem | null>(null);

  const rawSlug = slug || (lottieKey && lottieKey.includes('-') ? lottieKey : '');
  const resolvedSlug = rawSlug.trim().toLowerCase();
  const canAnimate = VALID_GIFT_SLUG_RE.test(resolvedSlug);

  const webpUrl =
    resolvedSlug && !imgFailed
      ? `https://nft.fragment.com/gift/${encodeURIComponent(resolvedSlug)}.webp`
      : null;

  useEffect(() => {
    setImgFailed(false);
    setAnimFailed(false);
    setIsAnimReady(false);
  }, [resolvedSlug]);

  // Track viewport visibility so only on-screen gifts lazy-load and play
  useEffect(() => {
    if (!canAnimate) {
      setIsVisible(false);
      return;
    }
    const el = wrapperRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setIsVisible(Boolean(entry && entry.isIntersecting));
      },
      { threshold: 0.05 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [canAnimate, resolvedSlug]);

  // Pause active animation when the tab/Mini App goes into the background
  useEffect(() => {
    const handleVisibilityChange = () => {
      const anim = animRef.current;
      if (!anim) return;
      if (document.hidden) {
        anim.pause();
      } else if (isVisible) {
        anim.play();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isVisible]);

  // Mount looping Lottie animation while visible; pause and destroy when off-screen
  useEffect(() => {
    const destroyAnim = () => {
      if (animRef.current) {
        try {
          animRef.current.pause();
          animRef.current.destroy();
        } catch {
          // Ignore teardown errors from partially initialized instances
        }
        animRef.current = null;
      }
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
      setIsAnimReady(false);
    };

    if (!isVisible || !canAnimate || animFailed) {
      destroyAnim();
      return;
    }

    let cancelled = false;

    const mount = async () => {
      const animationData = await fetchGiftLottieJson(resolvedSlug);
      if (cancelled) return;

      if (!animationData || !containerRef.current) {
        setAnimFailed(true);
        setIsAnimReady(false);
        return;
      }

      destroyAnim();

      try {
        const anim = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: true,
          autoplay: !document.hidden,
          animationData: cloneLottieData(animationData),
          rendererSettings: {
            preserveAspectRatio: 'xMidYMid meet',
          },
        });
        animRef.current = anim;

        const onReady = () => {
          if (cancelled || animRef.current !== anim) return;
          setIsAnimReady(true);
        };

        const onFail = () => {
          if (cancelled || animRef.current !== anim) return;
          destroyAnim();
          setAnimFailed(true);
        };

        anim.addEventListener('DOMLoaded', onReady);
        anim.addEventListener('data_failed', onFail);

        if (anim.isLoaded) {
          onReady();
        }
      } catch {
        if (!cancelled) {
          destroyAnim();
          setAnimFailed(true);
        }
      }
    };

    void mount();

    return () => {
      cancelled = true;
      destroyAnim();
    };
  }, [isVisible, canAnimate, animFailed, resolvedSlug]);

  return (
    <div
      ref={wrapperRef}
      className={`relative overflow-hidden select-none flex items-center justify-center ${className}`}
      style={{
        background: `radial-gradient(circle at 50% 45%, ${backdropColor} 0%, ${backdropSecondaryColor} 100%)`,
      }}
    >
      {/* Static webp shown until Lottie is ready, or permanently if animation fails */}
      {webpUrl ? (
        <img
          src={webpUrl}
          alt={resolvedSlug}
          loading={size === 'lg' ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`relative z-10 w-full h-full object-contain transition-opacity duration-200 ${
            isAnimReady ? 'opacity-0' : 'opacity-100'
          }`}
        />
      ) : (
        <div
          className={`relative z-10 flex items-center justify-center w-full h-full transition-opacity duration-200 ${
            isAnimReady ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div
            className="rounded-2xl flex items-center justify-center border border-white/10"
            style={{
              width: size === 'lg' ? 84 : size === 'sm' ? 32 : 52,
              height: size === 'lg' ? 84 : size === 'sm' ? 32 : 52,
              backgroundColor: `${accentColor}22`,
            }}
          >
            <SymbolGlyph
              iconKey={symbolIconKey}
              size={size === 'lg' ? 38 : size === 'sm' ? 16 : 24}
              className="text-white/70"
            />
          </div>
        </div>
      )}

      {/* Looping Lottie layer (mounted only while visible on screen) */}
      {canAnimate && (
        <div
          ref={containerRef}
          className={`absolute inset-0 z-20 flex items-center justify-center pointer-events-none transition-opacity duration-200 ${
            isAnimReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};
