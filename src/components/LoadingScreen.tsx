import React, { useEffect, useState } from 'react';
import { dataProvider } from '../data/DataProvider';

interface LoadingScreenProps {
  onComplete: () => void;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(12);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    let mounted = true;
    const startTime = performance.now();

    const preload = async () => {
      const preloadImage = (src: string) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = src;
        });

      const timer1 = setTimeout(() => mounted && setProgress(45), 250);
      const timer2 = setTimeout(() => mounted && setProgress(78), 650);

      try {
        await Promise.all([
          preloadImage('/assets/logo.png'),
          dataProvider.getHealth().catch(() => null),
          dataProvider.getGifts({ limit: 10 }).catch(() => null),
          document.fonts?.ready ?? Promise.resolve(),
        ]);
      } catch {
        // Proceed even if a preload rejects
      }

      const elapsed = performance.now() - startTime;
      const minDuration = 1200;
      const remaining = Math.max(0, minDuration - elapsed);

      setTimeout(() => {
        if (!mounted) return;
        setProgress(100);
        setTimeout(() => {
          if (!mounted) return;
          setExiting(true);
          setTimeout(() => {
            if (mounted) onComplete();
          }, 280);
        }, 180);
      }, remaining);

      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
      };
    };

    void preload();

    return () => {
      mounted = false;
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center transition-all duration-300 ease-out ${
        exiting ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #192642 0%, #121212 64%, #0B0B0D 100%)',
      }}
      aria-label="Loading Acquisition"
    >
      <div className="relative flex items-center justify-center">
        {/* Soft pulsing glow */}
        <div
          className="absolute w-40 h-40 rounded-full blur-2xl animate-pulse-glow"
          style={{
            background:
              'radial-gradient(circle, rgba(47, 107, 255, 0.55) 0%, rgba(56, 189, 248, 0.15) 60%, transparent 100%)',
          }}
        />

        {/* Rotating gradient ring */}
        <div
          className="relative w-[128px] h-[128px] rounded-full p-[3px] animate-spin-slow"
          style={{
            background:
              'conic-gradient(from 0deg, #2F6BFF, #60A5FA, #1E293B, #2F6BFF)',
          }}
        >
          <div className="w-full h-full rounded-full bg-[#121212]" />
        </div>

        {/* Centered 120px circular logo */}
        <img
          src="/assets/logo.png"
          alt="Acquisition"
          referrerPolicy="no-referrer"
          className="absolute w-[120px] h-[120px] rounded-full object-cover shadow-2xl border border-white/10"
        />
      </div>

      {/* App Name fading in below */}
      <h1 className="mt-7 text-2xl font-bold tracking-tight text-white animate-[fadeIn_0.6s_ease-out_forwards]">
        Acquisition
      </h1>
      <p className="mt-1.5 text-xs text-[#8E8E93] font-medium tracking-wide">
        Telegram Gifts, Usernames & Numbers
      </p>

      {/* Thin animated progress bar */}
      <div className="mt-8 w-44 h-1 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#2F6BFF] via-[#5EA1FF] to-[#2F6BFF] transition-all duration-300 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
