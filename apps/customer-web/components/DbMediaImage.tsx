'use client';

import { API_BASE } from '@/lib/api';
import {
  Coffee01Icon,
  Home01Icon,
  Restaurant01Icon,
  ShoppingBag01Icon,
  Store01Icon,
} from '@allgo/ui/icons';
import { useState } from 'react';

export interface DbMediaImageProps {
  src?: string | null;
  alt: string;
  category?: string | null;
  className?: string;
}

type MediaTheme = {
  gradient: string;
  accentBg: string;
  icon: any;
  tag: string;
};

function getMediaTheme(alt: string, category?: string | null): MediaTheme {
  const haystack = `${alt} ${category || ''}`.toLowerCase();

  if (/(coffee|tea|drink|juice|beverage|shake|lassi|milk)/.test(haystack)) {
    return {
      gradient:
        'from-amber-100 via-orange-50 to-rose-100 text-amber-900 dark:from-amber-950/60 dark:via-orange-950/40 dark:to-rose-950/50 dark:text-amber-200',
      accentBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
      icon: Coffee01Icon,
      tag: category || 'Beverages & Dairy',
    };
  }

  if (/(grocery|mart|rice|oil|staple|dairy|milk|pantry|vegetable|fruit)/.test(haystack)) {
    return {
      gradient:
        'from-emerald-100 via-teal-50 to-cyan-100 text-emerald-900 dark:from-emerald-950/60 dark:via-teal-950/40 dark:to-cyan-950/50 dark:text-emerald-200',
      accentBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      icon: ShoppingBag01Icon,
      tag: category || 'Quick Mart',
    };
  }

  if (/(home|homemade|kitchen|seller|tiffin|idli|vada|dosa)/.test(haystack)) {
    return {
      gradient:
        'from-orange-100 via-amber-50 to-yellow-100 text-orange-900 dark:from-orange-950/60 dark:via-amber-950/40 dark:to-yellow-950/50 dark:text-orange-200',
      accentBg: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
      icon: Home01Icon,
      tag: category || 'Fresh Kitchen',
    };
  }

  if (
    /(store|restaurant|hotel|buhari|anjappar|biryani|chicken|paneer|kebab|tandoor)/.test(haystack)
  ) {
    return {
      gradient:
        'from-rose-100 via-orange-50 to-amber-100 text-rose-900 dark:from-rose-950/60 dark:via-orange-950/40 dark:to-amber-950/50 dark:text-rose-200',
      accentBg: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
      icon: Restaurant01Icon,
      tag: category || 'Freshly Prepared',
    };
  }

  return {
    gradient:
      'from-indigo-100 via-sky-50 to-cyan-100 text-indigo-900 dark:from-indigo-950/60 dark:via-sky-950/40 dark:to-cyan-950/50 dark:text-indigo-200',
    accentBg: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    icon: haystack.includes('store') ? Store01Icon : ShoppingBag01Icon,
    tag: category || 'AllGo Selection',
  };
}

const LOCAL_FALLBACK_FOOD = '/images/fallback-food.jpg';
const LOCAL_FALLBACK_GENERAL = '/images/fallback-general.jpg';

function getFallbackImageSrc(alt: string, category?: string | null): string {
  const haystack = `${alt} ${category || ''}`.toLowerCase();
  if (
    /(food|restaurant|hotel|buhari|anjappar|biryani|chicken|paneer|kebab|tandoor|home|homemade|kitchen|tiffin|idli|vada|dosa|coffee|tea|drink|juice|beverage|shake|lassi|meal|snack|cake|dessert|pizza|burger|curry|rice)/.test(
      haystack,
    )
  ) {
    return LOCAL_FALLBACK_FOOD;
  }
  return LOCAL_FALLBACK_GENERAL;
}

export function resolveDbImageUrl(src?: string | null): string | null {
  if (typeof src !== 'string') return null;
  const trimmed = src.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/images/')) {
    return trimmed;
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${API_BASE.replace(/\/+$/, '')}${trimmed}`;
  }
  return trimmed;
}

export function DbMediaImage({ src, alt, category, className = '' }: DbMediaImageProps) {
  const resolved = resolveDbImageUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const failed = Boolean(resolved && failedSrc === resolved);
  const isLoaded = Boolean(resolved && loadedSrc === resolved);

  if (resolved && !failed) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-muted/40">
        {!isLoaded && <div className="absolute inset-0 animate-pulse bg-muted/70" />}
        <img
          src={resolved}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoadedSrc(resolved)}
          onError={() => setFailedSrc(resolved)}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          } ${className}`}
        />
      </div>
    );
  }

  const theme = getMediaTheme(alt, category);
  const cleanTitle = alt.trim() || 'AllGo Item';
  const fallbackSrc = getFallbackImageSrc(alt, category);

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-linear-to-br ${theme.gradient} select-none ${className}`}
      title={cleanTitle}
    >
      <img
        src={fallbackSrc}
        alt={cleanTitle}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover"
      />
    </div>
  );
}
