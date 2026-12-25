'use client';

import { useQuery } from '@tanstack/react-query';
import { QrCode } from '@/components/tickets/qr-code';
import { Button } from '@/components/ui/button';
import { reservationsKey } from '@/hooks/use-reservations';
import { request } from '@/lib/api-client';
import type { Mode, ScanResult } from '@/lib/types';
import type { SampleTicket } from '@/mocks/tickets';

const LABELS: Partial<Record<ScanResult, string>> = {
  valid: 'A good one',
  already_used: 'Already used',
  too_early: 'Too early',
  not_today: 'For another day',
  wrong_location: 'For another location',
  showtime_ended: 'For a showing that’s over',
  void: 'Refunded',
};

/** Sample tickets to scan with a click, or with a phone's camera. Only in the demo. */
export default function DemoTickets({
  mode,
  locationId,
  isBusy,
  onTry,
}: {
  mode: Mode;
  locationId: string;
  isBusy: boolean;
  onTry: (token: string) => void;
}) {
  const { data } = useQuery({
    // Scanning refreshes reservations, so a used ticket is swapped for a fresh one.
    queryKey: [...reservationsKey(mode), 'demo-tickets', locationId],
    queryFn: () =>
      request<SampleTicket[]>(`/demo/tickets?locationId=${locationId}`, {
        mode,
      }),
  });
  const find = (result: string) =>
    data?.find((ticket) => ticket.result === result);
  const good = find('valid');
  const labels = Object.entries(LABELS).filter(([result]) => find(result));
  if (!labels.length) return null;

  return (
    <section className="flex items-start gap-5 rounded-xl bg-secondary p-4">
      <div className="grid min-w-0 flex-1 gap-3">
        <p>
          <strong>This is a demo.</strong> Try a ticket:
        </p>
        <div className="flex flex-wrap gap-2">
          {labels.map(([result, label]) => (
            <Button
              key={result}
              size="sm"
              variant={result === 'valid' ? 'default' : 'outline'}
              disabled={isBusy}
              onClick={() => onTry(find(result)!.qrToken)}
            >
              {label}
            </Button>
          ))}
        </div>
        {good && (
          <p className="hidden text-sm text-muted-foreground lg:block">
            Or open this page on your phone and point it at the code.
          </p>
        )}
      </div>
      {good && (
        <QrCode
          value={good.qrToken}
          label="QR code of a good ticket"
          className="hidden size-28 shrink-0 rounded-md lg:block"
        />
      )}
    </section>
  );
}
