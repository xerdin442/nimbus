'use client';

import { TicketCheck, TriangleAlert } from 'lucide-react';
import { Link } from '@/components/shared/link';
import { buttonVariants } from '@/components/ui/button';
import { usePathname } from '@/hooks/use-navigation';
import { useBilling } from '@/hooks/use-settings';
import { type BillingAlert, billingAlert } from '@/lib/billing';
import { cn } from '@/lib/utils';

export function BillingNotice({
  alert: { title, body, isUrgent },
  children,
}: {
  alert: BillingAlert;
  /** What to do about it. */
  children?: React.ReactNode;
}) {
  const Icon = isUrgent ? TriangleAlert : TicketCheck;

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-card px-4 py-3"
    >
      <Icon
        aria-hidden
        className={cn('size-5 shrink-0', isUrgent && 'text-destructive')}
      />
      <div className="min-w-52 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">{body}</p>
      </div>
      {children}
    </div>
  );
}

/** Follows an owner around the dashboard, except to the page where they can fix it. */
export function BillingBanner() {
  const { data } = useBilling();
  const pathname = usePathname();
  const alert = data && billingAlert(data);
  if (!alert || pathname.startsWith('/billing')) return null;

  return (
    <div className="mb-8">
      <BillingNotice alert={alert}>
        <Link
          href="/billing"
          className={cn(
            buttonVariants({
              variant: alert.isUrgent ? 'default' : 'outline',
            }),
          )}
        >
          Open billing
        </Link>
      </BillingNotice>
    </div>
  );
}
