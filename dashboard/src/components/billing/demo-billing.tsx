'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { request } from '@/lib/api-client';
import { BILLING_SAMPLES, type BillingSample } from '@/mocks/billing';

/** Shows billing in each of its states. Only in the demo. */
export default function DemoBilling() {
  const queryClient = useQueryClient();
  const show = useMutation({
    mutationFn: (sample: BillingSample) =>
      request('/demo/billing', { method: 'POST', body: { sample } }),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  return (
    <section className="grid gap-3 rounded-xl bg-secondary p-4">
      <p>
        <strong>This is a demo.</strong> The prices are made up and nothing is
        charged. See how billing looks:
      </p>
      <div className="flex flex-wrap gap-2">
        {Object.entries(BILLING_SAMPLES).map(([sample, label]) => (
          <Button
            key={sample}
            size="sm"
            variant="outline"
            disabled={show.isPending}
            onClick={() => show.mutate(sample as BillingSample)}
          >
            {label}
          </Button>
        ))}
      </div>
    </section>
  );
}
