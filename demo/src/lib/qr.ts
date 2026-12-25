import { create } from 'qrcode';

/** Quiet space scanners need around the code, in modules. */
const MARGIN = 2;

/** A QR code as one SVG path, a module to a unit, with the box that holds it. */
export const qrPath = (value: string) => {
  const { size, data } = create(value, { errorCorrectionLevel: 'M' }).modules;
  const width = size + MARGIN * 2;
  return {
    margin: MARGIN,
    viewBox: `${-MARGIN} ${-MARGIN} ${width} ${width}`,
    path: Array.from(data, (isDark, index) =>
      isDark ? `M${index % size} ${Math.floor(index / size)}h1v1h-1z` : '',
    ).join(''),
  };
};
