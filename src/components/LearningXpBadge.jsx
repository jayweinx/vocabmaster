import React from 'react';

export function LearningXpToast({ feedback }) {
  if (!feedback) return null;
  return <div role="status" aria-live="polite" className="pointer-events-none fixed right-3 top-3 z-[90] max-w-[calc(100vw-1.5rem)] rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-black text-amber-800 shadow-lg sm:right-6 sm:top-5">
    +{feedback.amount} XP{feedback.recovered ? ' · Recovered!' : ''}
  </div>;
}

export function SessionXpLine({ amount, className = '' }) {
  return <p className={`text-sm font-black text-amber-700 ${className}`}>Learning XP: +{amount} XP</p>;
}
