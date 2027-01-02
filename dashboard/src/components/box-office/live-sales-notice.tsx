'use client';

import { useSession } from '@/hooks/use-session';
import { useModeStore } from '@/lib/store';

/** Why nothing can be sold yet, in live mode before the cinema is set up. */
export function LiveSalesNotice() {
  const mode = useModeStore((state) => state.mode);
  const { data: session } = useSession();
  if (mode === 'test' || session?.organization?.isVerified !== false) {
    return null;
  }

  return (
    <p className="max-w-[65ch] justify-self-start rounded-lg bg-card px-4 py-3">
      Live sales open once your live Paystack key and email provider are
      connected. Until then, switch to test mode to practise.
    </p>
  );
}
