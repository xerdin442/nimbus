'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

/** A movie's poster, or its title when there is no image or it doesn't load. */
export function Poster({
  title,
  url,
  className,
}: {
  title: string;
  url: string | null;
  className?: string;
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  return (
    <span
      aria-hidden
      className={cn(
        '@container block aspect-2/3 overflow-hidden rounded-lg bg-night text-[#fbe9d0]',
        className,
      )}
    >
      {url && url !== brokenUrl ? (
        // Posters can come from any site, which next/image doesn't allow.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBrokenUrl(url)}
          className="size-full object-cover"
        />
      ) : (
        <span className="type-heading flex size-full items-end p-[8%] text-[13cqw] wrap-anywhere">
          {title}
        </span>
      )}
    </span>
  );
}
