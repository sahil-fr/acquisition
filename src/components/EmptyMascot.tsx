import React from 'react';

interface EmptyMascotProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyMascot: React.FC<EmptyMascotProps> = ({
  title,
  subtitle,
  actionLabel = 'Clear search',
  onAction,
}) => {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
      {/* Floating AQ logo inside magnifying glass with soft blue glow */}
      <div className="relative w-32 h-32 mb-5 flex items-center justify-center">
        <div
          className="absolute inset-1 rounded-full bg-[#2F6BFF]/30 blur-2xl animate-pulse-glow pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative animate-float-gentle">
          <div className="relative w-24 h-24 rounded-full p-[3px] bg-gradient-to-br from-[#60A5FA] via-[#2F6BFF] to-[#1E3A8A] shadow-[0_0_28px_rgba(47,107,255,0.45)]">
            <div className="w-full h-full rounded-full bg-[#16181F] border border-white/15 flex items-center justify-center overflow-hidden p-3">
              <img
                src="/assets/logo.png"
                alt="Acquisition"
                className="w-full h-full object-contain rounded-xl drop-shadow"
              />
            </div>
            {/* Glass specular glint */}
            <div
              className="absolute top-2.5 left-3.5 w-6 h-2.5 rounded-full bg-white/25 -rotate-35 blur-[1px] pointer-events-none"
              aria-hidden="true"
            />
          </div>
          {/* Magnifying glass handle */}
          <div
            className="absolute -bottom-3 -right-2 w-10 h-3.5 rounded-full bg-gradient-to-r from-[#2F6BFF] to-[#1D4ED8] border border-white/20 shadow-lg rotate-45 origin-left"
            aria-hidden="true"
          />
        </div>
      </div>

      <h3 className="text-[17px] font-semibold text-white">{title}</h3>
      {subtitle && (
        <p className="mt-1.5 text-sm text-[#8E8E93] max-w-[270px] leading-relaxed">
          {subtitle}
        </p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 px-5 py-2.5 rounded-xl bg-[#2F6BFF] hover:bg-[#4279FF] active:scale-[0.98] text-sm font-semibold text-white transition-all shadow-lg shadow-[#2F6BFF]/25"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};
