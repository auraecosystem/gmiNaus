import React from 'react';

interface GeminiMarkProps {
  className?: string;
  spinning?: boolean;
}

export const GeminiMark: React.FC<GeminiMarkProps> = ({
  className = 'w-6 h-6',
  spinning = false,
}) => {
  const gradId = React.useId();
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={`${className} ${spinning ? 'animate-[spin_2.4s_linear_infinite]' : ''}`}
    >
      <defs>
        <linearGradient id={gradId} x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1A73E8" />
          <stop offset="55%" stopColor="#4285F4" />
          <stop offset="100%" stopColor="#8AB4F8" />
        </linearGradient>
      </defs>
      <path
        d="M14 2C14.35 8.95 19.05 13.65 26 14C19.05 14.35 14.35 19.05 14 26C13.65 19.05 8.95 14.35 2 14C8.95 13.65 13.65 8.95 14 2Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
};
