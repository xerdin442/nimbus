import type { ReactNode } from 'react';
import { NIGHT } from './theme';

/**
 * Gmail's iPhone app inverts dark emails in dark mode and offers no way to opt out. It leaves
 * gradients alone, so the backgrounds become gradients. Text is white on black, then blended:
 * "difference" gives the same white on black whether or not Gmail inverted the pair, "screen"
 * drops the black, and dark text is that white subtracted from the pass's yellow.
 *
 * Only Gmail puts a `<u>` before the body, so other apps never see any of this.
 */
const flat = (color: string) => `linear-gradient(${color},${color})`;

/** What is left of the pass's yellow once its ink is taken away. */
const YELLOW_LESS_INK = '#e78e13';

export const KEEP_COLORS_CSS = `
u + .body .keep-page { background-image: ${flat(NIGHT.page)}; }
u + .body .keep-pass { background-image: ${flat(NIGHT.pass)}; }
u + .body .keep-white { background-color: #000000; color: #ffffff; mix-blend-mode: difference; }
u + .body .keep-light { background-color: #000000; mix-blend-mode: screen; }
u + .body .keep-soft { opacity: 0.7; }
u + .body .keep-ink { background-image: ${flat(YELLOW_LESS_INK)}; mix-blend-mode: difference; }
u + .body .keep-mask { background-color: #000000; mix-blend-mode: multiply; }
`;

const block = { display: 'block' };

/** Light text on the dark page. Colours inside it must come from the parent. */
export function LightText({
  isSoft,
  children,
}: {
  isSoft?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={isSoft ? 'keep-light keep-soft' : 'keep-light'}
      style={block}
    >
      <span className="keep-white" style={block}>
        {children}
      </span>
    </span>
  );
}

/** Dark text on the yellow pass or button. Colours inside it must come from the parent. */
export function DarkText({ children }: { children: ReactNode }) {
  return (
    <span className="keep-ink" style={block}>
      <span className="keep-mask" style={block}>
        <span className="keep-white" style={block}>
          {children}
        </span>
      </span>
    </span>
  );
}
