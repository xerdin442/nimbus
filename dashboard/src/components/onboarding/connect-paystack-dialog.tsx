'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Field, FormError } from '@/components/shared/field';
import { LoadingButton } from '@/components/shared/loading-button';
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { paymentsKey } from '@/hooks/use-settings';
import { ORGANIZATION_KEY } from '@/hooks/use-setup';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { paystackKeySchema } from '@/lib/schema';
import type { Mode } from '@/lib/types';

export function ConnectPaystackDialog({
  mode,
  onDone,
}: {
  mode: Mode;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm({
    resolver: zodResolver(paystackKeySchema(mode)),
    defaultValues: { secretKey: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async ({ secretKey }) => {
    try {
      await api.payments.connect(mode, secretKey);
      await Promise.all(
        [ORGANIZATION_KEY, paymentsKey(mode)].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
      toast.success(`Paystack ${mode} key connected`);
      onDone();
    } catch (error) {
      form.setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Connect Paystack</DialogTitle>
        <DialogDescription>
          {mode === 'test'
            ? 'Test payments use Paystack’s test cards, so no money moves.'
            : 'Customers pay straight into your Paystack account.'}{' '}
          Find the key in Paystack under Settings, API Keys & Webhooks.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} noValidate className="grid gap-5">
        <Field
          label={mode === 'test' ? 'Test secret key' : 'Live secret key'}
          hint="Nimbus encrypts it and never shows it again."
          error={errors.secretKey?.message}
        >
          <Input
            type="password"
            autoComplete="off"
            placeholder={`sk_${mode}_`}
            {...form.register('secretKey')}
          />
        </Field>
        <FormError message={errors.root?.message} />
        <LoadingButton type="submit" loading={isSubmitting}>
          Connect Paystack
        </LoadingButton>
      </form>
    </DialogContent>
  );
}
