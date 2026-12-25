import React from 'react';
import { CheckCircle2, Info, AlertCircle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const ToastContainer: React.FC = () => {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-[76px] left-1/2 -translate-x-1/2 z-[90] flex justify-center w-[92%] max-w-sm pointer-events-none">
      {toasts.slice(-1).map((toast) => (
        <button
          key={toast.id}
          type="button"
          onClick={() => dismissToast(toast.id)}
          className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#222226]/95 backdrop-blur-md border border-white/10 shadow-2xl text-left text-xs font-medium text-white transition-all max-w-full"
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
          ) : toast.type === 'error' ? (
            <AlertCircle size={14} className="text-red-400 shrink-0" />
          ) : (
            <Info size={14} className="text-[#2F6BFF] shrink-0" />
          )}
          <span className="truncate">{toast.text}</span>
        </button>
      ))}
    </div>
  );
};
