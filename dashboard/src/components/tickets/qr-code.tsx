import { create } from 'qrcode';
import { useMemo } from 'react';

/** Quiet space scanners need around the code, in modules. */
const MARGIN = 2;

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
  const { size, path } = useMemo(() => {
    const { size, data } = create(value, {
      errorCorrectionLevel: 'M',
    }).modules;
    return {
      size,
      path: Array.from(data, (isDark, index) =>
        isDark ? `M${index % size} ${Math.floor(index / size)}h1v1h-1z` : '',
      ).join(''),
    };
  }, [value]);

  return (
    <svg
      viewBox={`${-MARGIN} ${-MARGIN} ${size + MARGIN * 2} ${size + MARGIN * 2}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect x={-MARGIN} y={-MARGIN} width="100%" height="100%" fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
