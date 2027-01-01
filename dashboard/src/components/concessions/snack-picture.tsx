'use client';

import {
  Cookie,
  CupSoda,
  type LucideIcon,
  Popcorn,
  ShoppingBasket,
} from 'lucide-react';
import { useState } from 'react';
import type { ConcessionCategory } from '@/lib/types';
import { cn } from '@/lib/utils';

const ICONS: Record<ConcessionCategory, LucideIcon> = {
  popcorn: Popcorn,
  drinks: CupSoda,
  snacks: Cookie,
  combos: ShoppingBasket,
};

/** What it looks like, or its category's icon when there's no picture or it doesn't load. */
export function SnackPicture({
  category,
  url,
  className,
}: {
  category: ConcessionCategory;
  url: string | null;
  className?: string;
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const Icon = ICONS[category];

  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center overflow-hidden rounded-lg bg-secondary text-muted-foreground',
        className,
      )}
    >
      {url && url !== brokenUrl ? (
        // Uploaded pictures live on another site, which next/image doesn't allow.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          loading="lazy"
          onError={() => setBrokenUrl(url)}
          className="size-full object-cover"
        />
      ) : (
        <Icon className="size-2/5" strokeWidth={1.5} />
      )}
    </span>
  );
}
