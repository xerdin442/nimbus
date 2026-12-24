'use client';

import { useState } from 'react';
import { hash } from '@/lib/movies';
import { cn } from '@/lib/utils';

/** Paper, two inks, the title's colour, and the light it throws, which shows on dark and pale alike. */
const PALETTES = [
  {
    paper: '#f4b942',
    shape: '#b8325a',
    accent: '#0d2b2f',
    title: '#0d2b2f',
    glow: '#b8325a',
  },
  {
    paper: '#8c2246',
    shape: '#f4b942',
    accent: '#e58aa0',
    title: '#fdf1e0',
    glow: '#e58aa0',
  },
  {
    paper: '#12444a',
    shape: '#e9f1ec',
    accent: '#f4b942',
    title: '#e9f1ec',
    glow: '#f4b942',
  },
  {
    paper: '#cfe0f2',
    shape: '#2f6fb0',
    accent: '#b8325a',
    title: '#122c47',
    glow: '#2f6fb0',
  },
  {
    paper: '#1d2a4a',
    shape: '#e8734a',
    accent: '#8fc1f0',
    title: '#f4ecdf',
    glow: '#e8734a',
  },
  {
    paper: '#e3e0c6',
    shape: '#4d7f7d',
    accent: '#e8734a',
    title: '#1d3a39',
    glow: '#e8734a',
  },
];
type Palette = (typeof PALETTES)[number];

export const posterPalette = (title: string): Palette =>
  PALETTES[hash(title) % PALETTES.length];

/** Drawn on a 200 by 300 sheet, above the title. */
const ARTWORK: ((palette: Palette) => React.ReactNode)[] = [
  // A sun going down in bands.
  ({ shape, accent }) => (
    <>
      <circle cx={100} cy={112} r={70} fill={shape} />
      {[112, 130, 146, 160, 172].map((y, i) => (
        <rect key={y} y={y} width={200} height={5 + i * 2.5} fill={accent} />
      ))}
    </>
  ),
  // Ripples.
  ({ shape, accent }) => (
    <>
      {[128, 100, 72, 44].map((r) => (
        <circle
          key={r}
          cx={150}
          cy={66}
          r={r}
          fill="none"
          stroke={shape}
          strokeWidth={13}
        />
      ))}
      <circle cx={150} cy={66} r={20} fill={accent} />
    </>
  ),
  // Mountains and a moon.
  ({ shape, accent }) => (
    <>
      <circle cx={138} cy={62} r={32} fill={accent} />
      <path d="M-10 192 L62 72 L122 192 Z" fill={shape} />
      <path d="M70 192 L132 112 L214 192 Z" fill={shape} opacity={0.72} />
    </>
  ),
  // A spotlight finding someone.
  ({ shape, accent }) => (
    <>
      <path d="M28 -10 L58 -10 L172 192 L60 192 Z" fill={shape} />
      <ellipse cx={116} cy={192} rx={56} ry={9} fill={accent} />
      <circle cx={116} cy={140} r={11} fill={accent} />
      <path d="M100 192 Q100 155 116 155 Q132 155 132 192 Z" fill={accent} />
    </>
  ),
  // Rows of lit windows.
  ({ shape, accent }) => (
    <>
      {Array.from({ length: 20 }, (_, i) => (
        <rect
          key={i}
          x={22 + (i % 4) * 41}
          y={20 + Math.floor(i / 4) * 35}
          width={31}
          height={25}
          fill={i === 9 ? accent : shape}
        />
      ))}
    </>
  ),
  // Two arcs that meet.
  ({ shape, accent }) => (
    <>
      <path d="M0 190 A100 100 0 0 1 200 190 Z" fill={shape} />
      <path d="M50 10 A50 50 0 0 0 150 10 Z" fill={accent} />
      <circle cx={100} cy={76} r={9} fill={accent} />
    </>
  ),
];

/** Fits the longest word across the sheet and keeps long titles off the artwork, in hundredths of its width. */
const titleSize = (title: string): number => {
  const longest = Math.max(...title.split(/\s+/).map(({ length }) => length));
  const roomy = title.length > 40 ? 9 : title.length > 18 ? 12.5 : 15;
  return Math.min(roomy, 145 / longest);
};

function DrawnPoster({ title }: { title: string }) {
  const seed = hash(title);
  const palette = posterPalette(title);
  const artwork = ARTWORK[Math.floor(seed / PALETTES.length) % ARTWORK.length];

  return (
    <div
      className="@container relative size-full"
      style={{ backgroundColor: palette.paper, color: palette.title }}
    >
      <svg viewBox="0 0 200 300" className="absolute inset-0 size-full">
        {artwork(palette)}
      </svg>
      <p
        className="type-heading absolute inset-x-[8%] bottom-[5%] line-clamp-4 font-extrabold wrap-anywhere"
        style={{ fontSize: `${titleSize(title)}cqw` }}
      >
        {title}
      </p>
    </div>
  );
}

/** A movie's poster, or one drawn from its title when there is no image or it doesn't load. */
export function Poster({
  title,
  url,
  className,
  onBroken,
}: {
  title: string;
  url: string | null;
  className?: string;
  onBroken?: (url: string) => void;
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  return (
    <div
      aria-hidden
      className={cn(
        'aspect-2/3 overflow-hidden rounded-sm bg-secondary',
        className,
      )}
    >
      {url && url !== brokenUrl ? (
        // Posters can come from any site, which next/image doesn't allow.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => {
            setBrokenUrl(url);
            onBroken?.(url);
          }}
          className="size-full object-cover"
        />
      ) : (
        <DrawnPoster title={title} />
      )}
    </div>
  );
}
