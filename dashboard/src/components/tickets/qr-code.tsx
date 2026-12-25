import { useMemo } from 'react';
import { qrPath } from '@/lib/qr';

/** Always dark on white, whatever the lighting, so any scanner reads it. */
export function QrCode({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const { margin, viewBox, path } = useMemo(() => qrPath(value), [value]);

  return (
    <svg
      viewBox={viewBox}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect x={-margin} y={-margin} width="100%" height="100%" fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
