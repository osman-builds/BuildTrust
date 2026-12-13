import React from 'react';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'dark',
  compact = false,
  className = '',
}) => {
  const titleColor = variant === 'light' ? 'text-white' : 'text-slate-900';
  const subColor = variant === 'light' ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 ring-1 ring-white/15 shadow-sm overflow-hidden">
        <svg
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-6 w-6"
          aria-hidden="true"
        >
          <path
            d="M18 3L6 8.2V16.8C6 24.4 11.1 30.8 18 33C24.9 30.8 30 24.4 30 16.8V8.2L18 3Z"
            fill="#0F172A"
            stroke="#10B981"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 19.5V14.5L18 11L23.5 14.5V19.5"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14 19.2L16.8 22L22.5 16.3"
            stroke="#10B981"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className={`text-base font-bold tracking-tight ${titleColor}`}>
            Build<span className="text-emerald-500">Trust</span>
          </div>
          <div className={`text-[10px] font-medium uppercase tracking-wider ${subColor}`}>
            Escrow &amp; Site Vault
          </div>
        </div>
      )}
    </div>
  );
};
